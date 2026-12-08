using Hangfire;
using Hangfire.PostgreSql;
using MimeKit;
using SCMS.Business.Services.Identity;
using SCMS.Business.Services.Payments;

namespace SCMS.Api.Email;

internal static class EmailRegistration
{
    public static void AddEmailDelivery(this IServiceCollection services, IConfiguration configuration, IWebHostEnvironment environment)
    {
        IConfigurationSection section = configuration.GetSection("Email");
        services.AddOptions<EmailOptions>()
            .Bind(section)
            .Validate(options => options.Mode is EmailOptions.Disabled or EmailOptions.Pickup or EmailOptions.Smtp,
                "Email:Mode must be Disabled, Pickup or Smtp.")
            .Validate(options => options.Mode != EmailOptions.Pickup ||
                (environment.IsDevelopment() && !string.IsNullOrWhiteSpace(options.PickupDirectory)),
                "Email pickup is only supported in Development with a configured directory.")
            .Validate(options => options.Mode != EmailOptions.Smtp ||
                (!string.IsNullOrWhiteSpace(options.Host) && options.Port is > 0 and <= 65535 &&
                    MailboxAddress.TryParse(options.From, out _) &&
                    (string.IsNullOrWhiteSpace(options.Username) == string.IsNullOrWhiteSpace(options.Password))),
                "Configure an SMTP host, port, sender and both username and password if authentication is required.")
            .ValidateOnStart();

        services.AddSingleton<IEmailSender, SmtpEmailSender>();
        services.AddScoped<IActivationGuideDelivery, ActivationGuideDelivery>();
        services.AddScoped<PaymentReceiptEmailJob>();
        bool enablePaymentJobs = configuration.GetValue<bool?>("PaymentJobs:Enabled") ?? !environment.IsDevelopment();
        if (section["Mode"] == EmailOptions.Smtp || enablePaymentJobs)
        {
            string connectionString = configuration.GetConnectionString("Default") ??
                throw new InvalidOperationException("The Default connection string is required for the email retry queue.");
            services.AddHangfire(config => config.UsePostgreSqlStorage(storage => storage.UseNpgsqlConnection(connectionString)));
            services.AddHangfireServer();
        }

        if (section["Mode"] == EmailOptions.Smtp)
        {
            services.AddScoped<IOtpEmailQueue, HangfireOtpEmailQueue>();
            services.AddScoped<IReceiptEmailQueue, HangfireReceiptEmailQueue>();
        }
        else
        {
            services.AddScoped<IOtpEmailQueue, PickupOtpEmailQueue>();
            if (section["Mode"] == EmailOptions.Pickup)
            {
                services.AddScoped<IReceiptEmailQueue, PickupReceiptEmailQueue>();
            }
            else
            {
                services.AddScoped<IReceiptEmailQueue, DisabledReceiptEmailQueue>();
            }
        }
    }
}
