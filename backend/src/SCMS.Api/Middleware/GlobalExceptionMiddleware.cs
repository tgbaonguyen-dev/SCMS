using System.Globalization;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Services.Identity;

namespace SCMS.Api.Middleware;

/// <summary>
/// Catches all unhandled exceptions in one place and turns them into standard JSON error responses.
/// Controllers stay free of try/catch blocks.
/// </summary>
public class GlobalExceptionMiddleware
{
    private static readonly JsonSerializerOptions _jsonOptions = new JsonSerializerOptions
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase
    };

    private readonly RequestDelegate _next;
    private readonly ILogger<GlobalExceptionMiddleware> _logger;

    public GlobalExceptionMiddleware(
        RequestDelegate next,
        ILogger<GlobalExceptionMiddleware> logger)
    {
        _next = next;
        _logger = logger;
    }

    public async Task InvokeAsync(HttpContext context)
    {
        try
        {
            await _next(context);
        }
        catch (OperationCanceledException) when (context.RequestAborted.IsCancellationRequested)
        {
            _logger.LogDebug(
                "Request {Method} {Path} was cancelled by client",
                context.Request.Method,
                context.Request.Path);
            return;
        }
        catch (Exception ex)
        {
            if (context.Response.HasStarted)
            {
                _logger.LogError(
                    ex,
                    "Response already started before exception could be handled on {Method} {Path}",
                    context.Request.Method,
                    context.Request.Path);
                throw;
            }

            await WriteErrorResponseAsync(context, ex);
        }
    }

    private async Task WriteErrorResponseAsync(HttpContext context, Exception exception)
    {
        int statusCode;
        string code;
        string message;
        IReadOnlyDictionary<string, string[]>? errors = null;

        if (exception is AppException appException)
        {
            statusCode = appException.StatusCode;
            code = appException.Code;
            message = appException.Message;
            errors = appException.Errors;

            _logger.LogWarning(
                "Request {Method} {Path} failed with {StatusCode} ({Code}): {Message}",
                context.Request.Method,
                context.Request.Path,
                statusCode,
                code,
                message);
        }
        else if (exception is DbUpdateConcurrencyException)
        {
            // Triggered by PostgreSQL xmin optimistic concurrency check when two requests edit the same row.
            statusCode = StatusCodes.Status409Conflict;
            code = "CONCURRENCY_CONFLICT";
            message = "Dữ liệu vừa được cập nhật bởi thao tác khác. Vui lòng tải lại và thử lại.";

            _logger.LogWarning(
                "Concurrency conflict on {Method} {Path}",
                context.Request.Method,
                context.Request.Path);
        }
        else if (exception is BadHttpRequestException badHttpException)
        {
            if (badHttpException.StatusCode == StatusCodes.Status413PayloadTooLarge)
            {
                statusCode = StatusCodes.Status413PayloadTooLarge;
                code = "PAYLOAD_TOO_LARGE";
                message = "Dữ liệu tải lên vượt quá giới hạn cho phép.";
            }
            else if (badHttpException.StatusCode == StatusCodes.Status408RequestTimeout)
            {
                statusCode = StatusCodes.Status408RequestTimeout;
                code = "REQUEST_TIMEOUT";
                message = "Yêu cầu bị hết thời gian chờ. Vui lòng thử lại.";
            }
            else
            {
                statusCode = StatusCodes.Status400BadRequest;
                code = "BAD_REQUEST";
                message = "Yêu cầu không hợp lệ.";
            }

            _logger.LogWarning(
                "Bad HTTP request ({StatusCode}) on {Method} {Path}: {Message}",
                statusCode,
                context.Request.Method,
                context.Request.Path,
                badHttpException.Message);
        }
        else if (exception is PostgresException directPgException)
        {
            (statusCode, code, message) = MapPostgresException(directPgException, context.Request.Method);

            _logger.LogWarning(
                "Database error ({SqlState}, {Constraint}) on {Method} {Path}",
                directPgException.SqlState,
                directPgException.ConstraintName,
                context.Request.Method,
                context.Request.Path);
        }
        else if (exception is DbUpdateException dbUpdateException &&
                 dbUpdateException.InnerException is PostgresException pgException)
        {
            (statusCode, code, message) = MapPostgresException(pgException, context.Request.Method);

            _logger.LogWarning(
                "Database constraint error ({SqlState}, {Constraint}) on {Method} {Path}",
                pgException.SqlState,
                pgException.ConstraintName,
                context.Request.Method,
                context.Request.Path);
        }
        else
        {
            statusCode = StatusCodes.Status500InternalServerError;
            code = "INTERNAL_SERVER_ERROR";
            message = "Đã xảy ra lỗi hệ thống. Vui lòng thử lại sau.";

            _logger.LogError(
                exception,
                "Unhandled exception on {Method} {Path}",
                context.Request.Method,
                context.Request.Path);
        }

        var preservedCorsHeaders = context.Response.Headers
            .Where(h => h.Key.StartsWith("Access-Control-", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(h.Key, "Vary", StringComparison.OrdinalIgnoreCase))
            .ToList();

        context.Response.Clear();
        foreach (var header in preservedCorsHeaders)
        {
            context.Response.Headers[header.Key] = header.Value;
        }

        context.Response.StatusCode = statusCode;
        context.Response.ContentType = "application/json; charset=utf-8";
        var authError = exception as AuthException;
        int? retryAfterSeconds = authError?.RetryAfterSeconds ?? (exception as RateLimitException)?.RetryAfterSeconds;
        if (retryAfterSeconds is int retryAfter)
        {
            context.Response.Headers.RetryAfter = retryAfter.ToString(CultureInfo.InvariantCulture);
        }

        if (statusCode == StatusCodes.Status401Unauthorized)
        {
            context.Response.Headers.WWWAuthenticate = "Bearer";
        }

        var payload = new ErrorResponse
        {
            Code = code,
            Message = message,
            TraceId = context.TraceIdentifier,
            Errors = errors,
            MemberId = (exception as DuplicateMemberEmailException)?.MemberId,
            AttemptsRemaining = authError?.AttemptsRemaining,
            RetryAfterSeconds = retryAfterSeconds
        };

        string json = JsonSerializer.Serialize(payload, _jsonOptions);
        await context.Response.WriteAsync(json);
    }

    private static (int StatusCode, string Code, string Message) MapPostgresException(PostgresException pgException, string method)
    {
        if (pgException.SqlState == PostgresErrorCodes.UniqueViolation)
        {
            if (pgException.TableName is "room_types" or "equipment_units")
            {
                return (StatusCodes.Status409Conflict, "DUPLICATE_CONFLICT", "Tên này đã có trong danh mục.");
            }
            if (pgException.ConstraintName == "uq_users_email_norm")
            {
                return (StatusCodes.Status409Conflict, "EMAIL_ALREADY_REGISTERED", "Email đã được đăng ký.");
            }

            return (
                StatusCodes.Status409Conflict,
                "DUPLICATE_CONFLICT",
                "Dữ liệu bị trùng lặp với bản ghi đã tồn tại.");
        }

        if (pgException.SqlState == PostgresErrorCodes.ExclusionViolation)
        {
            return (
                StatusCodes.Status409Conflict,
                "SCHEDULE_CONFLICT",
                "Khung thời gian bị trùng với lịch đã tồn tại.");
        }

        if (pgException.SqlState == PostgresErrorCodes.ForeignKeyViolation)
        {
            if (pgException.ConstraintName is "fk_rooms_room_type" or "fk_equipment_unit")
            {
                string label = pgException.ConstraintName == "fk_rooms_room_type" ? "loại phòng" : "đơn vị tính";
                if (HttpMethods.IsDelete(method))
                {
                    return (StatusCodes.Status409Conflict, "REFERENCE_CONFLICT", $"Không thể xóa {label} đang được sử dụng.");
                }
                return (StatusCodes.Status400BadRequest, "INVALID_CATALOG_OPTION",
                    $"Vui lòng chọn {label} có trong danh mục. Mở lại biểu mẫu nếu danh mục vừa thay đổi.");
            }
            return (
                StatusCodes.Status409Conflict,
                "REFERENCE_CONFLICT",
                "Không thể thực hiện thao tác do dữ liệu đang được liên kết.");
        }

        if (pgException.SqlState == PostgresErrorCodes.CheckViolation)
        {
            return (
                StatusCodes.Status400BadRequest,
                "BUSINESS_RULE_VIOLATION",
                "Dữ liệu không thỏa mãn ràng buộc hợp lệ của hệ thống.");
        }

        if (pgException.SqlState == PostgresErrorCodes.StringDataRightTruncation)
        {
            return (
                StatusCodes.Status400BadRequest,
                "VALIDATION_ERROR",
                "Một trường dữ liệu vượt quá độ dài cho phép.");
        }

        if (pgException.SqlState == PostgresErrorCodes.NumericValueOutOfRange)
        {
            return (
                StatusCodes.Status400BadRequest,
                "VALIDATION_ERROR",
                "Giá trị số vượt quá giới hạn cho phép.");
        }

        return (
            StatusCodes.Status500InternalServerError,
            "DATABASE_ERROR",
            "Đã xảy ra lỗi khi lưu dữ liệu. Vui lòng thử lại sau.");
    }
}
