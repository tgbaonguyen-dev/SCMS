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
using SCMS.Data.Repositories.Membership;
using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Membership.MembershipPlans;

public class MembershipPlanService : IMembershipPlanService
{
    private readonly IMembershipPlanRepository _planRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly ICurrentUserAccessor _currentUser;
    private readonly IValidator<CreateMembershipPlanRequest> _createValidator;
    private readonly IValidator<UpdateMembershipPlanRequest> _updateValidator;
    private readonly ILogger<MembershipPlanService> _logger;

    public MembershipPlanService(
        IMembershipPlanRepository planRepository,
        IUnitOfWork unitOfWork,
        ICurrentUserAccessor currentUser,
        IValidator<CreateMembershipPlanRequest> createValidator,
        IValidator<UpdateMembershipPlanRequest> updateValidator,
        ILogger<MembershipPlanService> logger)
    {
        _planRepository = planRepository;
        _unitOfWork = unitOfWork;
        _currentUser = currentUser;
        _createValidator = createValidator;
        _updateValidator = updateValidator;
        _logger = logger;
    }

    public async Task<PagedResult<MembershipPlanDto>> GetListAsync(
        string? search,
        bool includeInactive,
        int? page,
        int? pageSize,
        CancellationToken ct = default)
    {
        var (safePage, safePageSize) = PaginationParams.Normalize(page, pageSize);

        var (items, totalCount) = await _planRepository.GetPagedAsync(
            search, includeInactive, safePage, safePageSize, ct);

        var dtos = items.Select(x => MembershipPlanDto.From(x.Plan, x.SoldCount)).ToList();
        return new PagedResult<MembershipPlanDto>(dtos, safePage, safePageSize, totalCount);
    }

    public async Task<IReadOnlyList<PublicMembershipPlanDto>> GetPublicActiveAsync(CancellationToken ct = default)
    {
        IReadOnlyList<MembershipPlan> plans = await _planRepository.GetPublicActiveAsync(ct);
        return plans.Select(PublicMembershipPlanDto.From).ToList();
    }

    public async Task<MembershipPlanDto> GetByIdAsync(int id, CancellationToken ct = default)
    {
        var found = await _planRepository.GetByIdWithSoldCountAsync(id, ct);
        if (found == null)
        {
            throw new NotFoundException($"Không tìm thấy gói thành viên với mã {id}.");
        }

        return MembershipPlanDto.From(found.Value.Plan, found.Value.SoldCount);
    }

    public async Task<MembershipPlanDto> CreateAsync(CreateMembershipPlanRequest request, CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_createValidator, request, ct);

        string trimmedName = request.Name.Trim();
        if (await _planRepository.ExistsByNameAsync(trimmedName, excludeId: null, ct))
        {
            throw new ConflictException("Tên gói đã tồn tại.");
        }

        DateTime now = DateTime.UtcNow;
        var plan = new MembershipPlan
        {
            Name = trimmedName,
            Price = request.Price,
            DurationDays = request.DurationDays,
            Description = NormalizeOptionalText(request.Description),
            IsOnSale = request.IsActive,
            CreatedAt = now,
            UpdatedAt = now
        };

        await _unitOfWork.ExecuteInTransactionAsync(async innerCt =>
        {
            _planRepository.Add(plan);
            await _unitOfWork.SaveChangesAsync(innerCt);

            _planRepository.AddAuditLog(new AuditLog
            {
                ActorId = _currentUser.UserId,
                Action = "MEMBERSHIP_PLAN_CREATED",
                EntityType = "MEMBERSHIP_PLAN",
                EntityId = plan.Id.ToString(CultureInfo.InvariantCulture),
                EntityCode = SCMS.Business.Common.AuditCodeHelper.Trim50(plan.Name),
                NewValues = JsonSerializer.Serialize(new { name = plan.Name, price = plan.Price, durationDays = plan.DurationDays, isActive = plan.IsOnSale }, ScmsJsonOptions.Default),
                CreatedAt = now
            });
            await _unitOfWork.SaveChangesAsync(innerCt);
        }, ct);

        _logger.LogInformation("Created membership plan {PlanId} ({PlanName})", plan.Id, plan.Name);

        return MembershipPlanDto.From(plan, soldCount: 0);
    }

    public async Task<MembershipPlanDto> UpdateAsync(int id, UpdateMembershipPlanRequest request, CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_updateValidator, request, ct);

        MembershipPlan? plan = await _planRepository.GetByIdForUpdateAsync(id, ct);
        if (plan == null)
        {
            throw new NotFoundException($"Không tìm thấy gói thành viên với mã {id}.");
        }

        string trimmedName = request.Name.Trim();
        if (await _planRepository.ExistsByNameAsync(trimmedName, excludeId: id, ct))
        {
            throw new ConflictException("Tên gói đã tồn tại.");
        }

        var oldValues = new { name = plan.Name, price = plan.Price, durationDays = plan.DurationDays, isActive = plan.IsOnSale };

        plan.Name = trimmedName;
        plan.Price = request.Price;
        plan.DurationDays = request.DurationDays;
        plan.Description = NormalizeOptionalText(request.Description);
        plan.IsOnSale = request.IsActive;

        _planRepository.AddAuditLog(new AuditLog
        {
            ActorId = _currentUser.UserId,
            Action = "MEMBERSHIP_PLAN_UPDATED",
            EntityType = "MEMBERSHIP_PLAN",
            EntityId = plan.Id.ToString(CultureInfo.InvariantCulture),
            EntityCode = SCMS.Business.Common.AuditCodeHelper.Trim50(plan.Name),
            OldValues = JsonSerializer.Serialize(oldValues, ScmsJsonOptions.Default),
            NewValues = JsonSerializer.Serialize(new { name = plan.Name, price = plan.Price, durationDays = plan.DurationDays, isActive = plan.IsOnSale }, ScmsJsonOptions.Default),
            CreatedAt = DateTime.UtcNow
        });

        await _unitOfWork.SaveChangesAsync(ct);

        int soldCount = await _planRepository.CountSoldAsync(id, ct);
        _logger.LogInformation("Updated membership plan {PlanId} ({PlanName})", plan.Id, plan.Name);

        return MembershipPlanDto.From(plan, soldCount);
    }

    public async Task DeleteAsync(int id, CancellationToken ct = default)
    {
        MembershipPlan? plan = await _planRepository.GetByIdForUpdateAsync(id, ct);
        if (plan == null)
        {
            throw new NotFoundException($"Không tìm thấy gói thành viên với mã {id}.");
        }

        // UC14: plans that have been sold cannot be deleted; mark IsOnSale = false instead.
        if (await _planRepository.HasEverBeenSoldAsync(id, ct))
        {
            throw new ConflictException("Gói đã từng được bán, không thể xóa. Vui lòng chuyển sang ngừng bán.");
        }

        DateTime now = DateTime.UtcNow;
        plan.DeletedAt = now;
        _planRepository.AddAuditLog(new AuditLog
        {
            ActorId = _currentUser.UserId,
            Action = "MEMBERSHIP_PLAN_DELETED",
            EntityType = "MEMBERSHIP_PLAN",
            EntityId = plan.Id.ToString(CultureInfo.InvariantCulture),
            EntityCode = SCMS.Business.Common.AuditCodeHelper.Trim50(plan.Name),
            OldValues = JsonSerializer.Serialize(new { name = plan.Name, price = plan.Price, durationDays = plan.DurationDays }, ScmsJsonOptions.Default),
            CreatedAt = now
        });

        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation("Soft-deleted membership plan {PlanId} ({PlanName})", plan.Id, plan.Name);
    }

    private static string? NormalizeOptionalText(string? value)
    {
        return string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    }
}
