using System.Globalization;
using System.Text.Json;
using FluentValidation;
using Microsoft.Extensions.Logging;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Common.Json;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Common.Validation;
using SCMS.Business.Services.Interfaces;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Catalog;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Business.Services.Catalog.Sports;

public class SportService : ISportService
{
    private readonly ISportRepository _sportRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly ICurrentUserAccessor _currentUser;
    private readonly IValidator<CreateSportRequest> _createValidator;
    private readonly IValidator<UpdateSportRequest> _updateValidator;
    private readonly ILogger<SportService> _logger;

    public SportService(
        ISportRepository sportRepository,
        IUnitOfWork unitOfWork,
        ICurrentUserAccessor currentUser,
        IValidator<CreateSportRequest> createValidator,
        IValidator<UpdateSportRequest> updateValidator,
        ILogger<SportService> logger)
    {
        _sportRepository = sportRepository;
        _unitOfWork = unitOfWork;
        _currentUser = currentUser;
        _createValidator = createValidator;
        _updateValidator = updateValidator;
        _logger = logger;
    }

    public async Task<PagedResult<SportDto>> GetListAsync(
        string? search,
        string? status,
        int? page,
        int? pageSize,
        CancellationToken ct = default)
    {
        var (safePage, safePageSize) = PaginationParams.Normalize(page, pageSize);

        var (items, totalCount) = await _sportRepository.GetPagedAsync(
            search, status, safePage, safePageSize, ct);

        var dtos = items.Select(x => SportDto.From(x.Sport, x.CourseCount)).ToList();
        return new PagedResult<SportDto>(dtos, safePage, safePageSize, totalCount);
    }

    public async Task<SportDto> GetByIdAsync(int id, CancellationToken ct = default)
    {
        var found = await _sportRepository.GetByIdWithCourseCountAsync(id, ct);
        if (found == null)
        {
            throw new NotFoundException($"Không tìm thấy môn học với mã {id}.");
        }

        return SportDto.From(found.Value.Sport, found.Value.CourseCount);
    }

    public async Task<SportDto> CreateAsync(CreateSportRequest request, CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_createValidator, request, ct);

        string trimmedName = request.Name.Trim();
        if (await _sportRepository.ExistsByNameAsync(trimmedName, excludeId: null, ct))
        {
            throw new ConflictException("Tên môn học đã tồn tại.");
        }

        DateTime now = DateTime.UtcNow;
        var sport = new Sport
        {
            Name = trimmedName,
            Description = NormalizeOptionalText(request.Description),
            ImageUrl = NormalizeOptionalText(request.ImageUrl),
            Status = ActiveStatuses.Active,
            CreatedAt = now,
            UpdatedAt = now
        };

        await _unitOfWork.ExecuteInTransactionAsync(async innerCt =>
        {
            _sportRepository.Add(sport);
            await _unitOfWork.SaveChangesAsync(innerCt);

            _sportRepository.AddAuditLog(new AuditLog
            {
                ActorId = _currentUser.UserId,
                Action = "SPORT_CREATED",
                EntityType = "SPORT",
                EntityId = sport.Id.ToString(CultureInfo.InvariantCulture),
                EntityCode = SCMS.Business.Common.AuditCodeHelper.Trim50(sport.Name),
                NewValues = JsonSerializer.Serialize(new { name = sport.Name, status = sport.Status }, ScmsJsonOptions.Default),
                CreatedAt = now
            });
            await _unitOfWork.SaveChangesAsync(innerCt);
        }, ct);

        _logger.LogInformation("Created sport {SportId} ({SportName})", sport.Id, sport.Name);

        return SportDto.From(sport, courseCount: 0);
    }

    public async Task<SportDto> UpdateAsync(int id, UpdateSportRequest request, CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_updateValidator, request, ct);

        Sport? sport = await _sportRepository.GetByIdForUpdateAsync(id, ct);
        if (sport == null)
        {
            throw new NotFoundException($"Không tìm thấy môn học với mã {id}.");
        }

        string trimmedName = request.Name.Trim();
        if (await _sportRepository.ExistsByNameAsync(trimmedName, excludeId: id, ct))
        {
            throw new ConflictException("Tên môn học đã tồn tại.");
        }

        var oldValues = new { name = sport.Name, status = sport.Status };

        sport.Name = trimmedName;
        sport.Description = NormalizeOptionalText(request.Description);
        sport.ImageUrl = NormalizeOptionalText(request.ImageUrl);

        if (!string.IsNullOrWhiteSpace(request.Status))
        {
            sport.Status = request.Status.Trim().ToUpperInvariant();
        }

        _sportRepository.AddAuditLog(new AuditLog
        {
            ActorId = _currentUser.UserId,
            Action = "SPORT_UPDATED",
            EntityType = "SPORT",
            EntityId = sport.Id.ToString(CultureInfo.InvariantCulture),
            EntityCode = SCMS.Business.Common.AuditCodeHelper.Trim50(sport.Name),
            OldValues = JsonSerializer.Serialize(oldValues, ScmsJsonOptions.Default),
            NewValues = JsonSerializer.Serialize(new { name = sport.Name, status = sport.Status }, ScmsJsonOptions.Default),
            CreatedAt = DateTime.UtcNow
        });

        await _unitOfWork.SaveChangesAsync(ct);

        int courseCount = await _sportRepository.CountActiveCoursesAsync(id, ct);
        _logger.LogInformation("Updated sport {SportId} ({SportName})", sport.Id, sport.Name);

        return SportDto.From(sport, courseCount);
    }

    public async Task DeleteAsync(int id, CancellationToken ct = default)
    {
        Sport? sport = await _sportRepository.GetByIdForUpdateAsync(id, ct);
        if (sport == null)
        {
            throw new NotFoundException($"Không tìm thấy môn học với mã {id}.");
        }

        // UC20: a sport with existing courses cannot be deleted; Manager should deactivate it instead.
        if (await _sportRepository.HasActiveCoursesAsync(id, ct))
        {
            throw new ConflictException("Môn học đã có khóa học, không thể xóa. Vui lòng chuyển sang ngừng sử dụng.");
        }

        DateTime now = DateTime.UtcNow;
        sport.DeletedAt = now;
        _sportRepository.AddAuditLog(new AuditLog
        {
            ActorId = _currentUser.UserId,
            Action = "SPORT_DELETED",
            EntityType = "SPORT",
            EntityId = sport.Id.ToString(CultureInfo.InvariantCulture),
            EntityCode = SCMS.Business.Common.AuditCodeHelper.Trim50(sport.Name),
            OldValues = JsonSerializer.Serialize(new { name = sport.Name, status = sport.Status }, ScmsJsonOptions.Default),
            CreatedAt = now
        });

        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation("Soft-deleted sport {SportId} ({SportName})", sport.Id, sport.Name);
    }

    private static string? NormalizeOptionalText(string? value)
    {
        return string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    }
}
