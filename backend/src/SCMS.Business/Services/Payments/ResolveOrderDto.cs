namespace SCMS.Business.Services.Payments;

public sealed record ResolveOrderDto(OrderDto Order, OrderDto? DifferenceOrder);
