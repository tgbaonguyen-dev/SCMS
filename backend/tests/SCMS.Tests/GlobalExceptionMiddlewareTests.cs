using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Npgsql;
using SCMS.Api.Middleware;
using SCMS.Business.Common.Exceptions;

namespace SCMS.Tests;

public class GlobalExceptionMiddlewareTests
{
    private static readonly JsonSerializerOptions _jsonOptions = new JsonSerializerOptions
    {
        PropertyNameCaseInsensitive = true
    };

    [Fact]
    public async Task ValidationExceptionReturns400WithFieldErrors()
    {
        var fieldErrors = new Dictionary<string, string[]>
        {
            ["phone"] = ["Số điện thoại không hợp lệ."]
        };

        var (statusCode, body) = await InvokeMiddlewareAsync(
            new ValidationException(fieldErrors));

        Assert.Equal(StatusCodes.Status400BadRequest, statusCode);
        Assert.Equal("VALIDATION_ERROR", body.Code);
        Assert.NotNull(body.Errors);
        Assert.True(body.Errors!.ContainsKey("phone"));
        Assert.Equal("Số điện thoại không hợp lệ.", body.Errors["phone"][0]);
    }

    [Fact]
    public async Task UnauthorizedExceptionReturns401()
    {
        var (statusCode, body) = await InvokeMiddlewareAsync(
            new UnauthorizedException("Token đã hết hạn."));

        Assert.Equal(StatusCodes.Status401Unauthorized, statusCode);
        Assert.Equal("UNAUTHORIZED", body.Code);
        Assert.Equal("Token đã hết hạn.", body.Message);
        Assert.Null(body.Errors);
    }

    [Fact]
    public async Task ForbiddenExceptionReturns403()
    {
        var (statusCode, body) = await InvokeMiddlewareAsync(
            new ForbiddenException("Bạn không phải huấn luyện viên phụ trách lớp này."));

        Assert.Equal(StatusCodes.Status403Forbidden, statusCode);
        Assert.Equal("FORBIDDEN", body.Code);
        Assert.Equal("Bạn không phải huấn luyện viên phụ trách lớp này.", body.Message);
        Assert.Null(body.Errors);
    }

    [Fact]
    public async Task NotFoundExceptionReturns404()
    {
        var (statusCode, body) = await InvokeMiddlewareAsync(
            new NotFoundException("Không tìm thấy lớp học."));

        Assert.Equal(StatusCodes.Status404NotFound, statusCode);
        Assert.Equal("NOT_FOUND", body.Code);
        Assert.Equal("Không tìm thấy lớp học.", body.Message);
    }

    [Fact]
    public async Task ConflictExceptionReturns409()
    {
        var (statusCode, body) = await InvokeMiddlewareAsync(
            new ConflictException("Lớp đã đủ sĩ số.", "CLASS_FULL"));

        Assert.Equal(StatusCodes.Status409Conflict, statusCode);
        Assert.Equal("CLASS_FULL", body.Code);
        Assert.Equal("Lớp đã đủ sĩ số.", body.Message);
    }

    [Fact]
    public async Task BusinessExceptionReturns400()
    {
        var (statusCode, body) = await InvokeMiddlewareAsync(
            new BusinessException("Không thể mở đăng ký lớp chưa có lịch học."));

        Assert.Equal(StatusCodes.Status400BadRequest, statusCode);
        Assert.Equal("BUSINESS_RULE_VIOLATION", body.Code);
    }

    [Fact]
    public async Task ConcurrencyExceptionReturns409()
    {
        var (statusCode, body) = await InvokeMiddlewareAsync(
            new DbUpdateConcurrencyException("xmin mismatch"));

        Assert.Equal(StatusCodes.Status409Conflict, statusCode);
        Assert.Equal("CONCURRENCY_CONFLICT", body.Code);
    }

    [Theory]
    [InlineData(PostgresErrorCodes.UniqueViolation, "DUPLICATE_CONFLICT")]
    [InlineData(PostgresErrorCodes.ExclusionViolation, "SCHEDULE_CONFLICT")]
    [InlineData(PostgresErrorCodes.ForeignKeyViolation, "REFERENCE_CONFLICT")]
    public async Task PostgresConstraintViolationReturns409(string sqlState, string expectedCode)
    {
        var pgException = new PostgresException("constraint error", "ERROR", "ERROR", sqlState);
        var dbUpdateException = new DbUpdateException("save failed", pgException);

        var (statusCode, body) = await InvokeMiddlewareAsync(dbUpdateException);

        Assert.Equal(StatusCodes.Status409Conflict, statusCode);
        Assert.Equal(expectedCode, body.Code);
    }

    [Fact]
    public async Task UnexpectedExceptionReturns500WithoutLeakingInternalDetails()
    {
        var (statusCode, body) = await InvokeMiddlewareAsync(
            new InvalidOperationException("Sensitive SQL connection detail"));

        Assert.Equal(StatusCodes.Status500InternalServerError, statusCode);
        Assert.Equal("INTERNAL_SERVER_ERROR", body.Code);
        Assert.DoesNotContain("Sensitive SQL", body.Message);
        Assert.False(string.IsNullOrWhiteSpace(body.TraceId));
    }

    private static async Task<(int StatusCode, ErrorResponse Body)> InvokeMiddlewareAsync(Exception exceptionToThrow)
    {
        var context = new DefaultHttpContext();
        context.Response.Body = new MemoryStream();
        context.TraceIdentifier = "test-trace-id";

        RequestDelegate next = _ => throw exceptionToThrow;
        var middleware = new GlobalExceptionMiddleware(next, NullLogger<GlobalExceptionMiddleware>.Instance);

        await middleware.InvokeAsync(context);

        context.Response.Body.Seek(0, SeekOrigin.Begin);
        using var reader = new StreamReader(context.Response.Body);
        string rawJson = await reader.ReadToEndAsync();

        var body = JsonSerializer.Deserialize<ErrorResponse>(rawJson, _jsonOptions);
        Assert.NotNull(body);

        return (context.Response.StatusCode, body!);
    }
}
