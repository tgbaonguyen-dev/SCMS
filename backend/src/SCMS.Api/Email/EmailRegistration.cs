using Hangfire;
using Hangfire.PostgreSql;
using MimeKit;
using SCMS.Business.Services.Identity;
using SCMS.Business.Services.Notifications;
using SCMS.Business.Services.Payments;

namespace SCMS.Api.Email;

internal static class EmailRegistration
{
    public static void AddEmailDelivery(this IServiceCollection services, IConfiguration configuration, IWebHostEnvironment environment)
    {
        IConfigurationSection section = configuration.GetSection("Email");
        services.AddOptions<EmailOptions>()
            .Bind(section)
            .Validate(options => options.Mode is EmailOptions.Disabled or EmailOptions.Pickup or EmailOptions.Smtp or EmailOptions.Resend,
                "Email:Mode must be Disabled, Pickup, Smtp or Resend.")
            .Validate(options => options.Mode != EmailOptions.Pickup ||
                (environment.IsDevelopment() && !string.IsNullOrWhiteSpace(options.PickupDirectory)),
                "Email pickup is only supported in Development with a configured directory.")
            .Validate(options => options.Mode != EmailOptions.Smtp ||
                (!string.IsNullOrWhiteSpace(options.Host) && options.Port is > 0 and <= 65535 &&
                    MailboxAddress.TryParse(options.From, out _) &&
                    (string.IsNullOrWhiteSpace(options.Username) == string.IsNullOrWhiteSpace(options.Password))),
                "Configure an SMTP host, port, sender and both username and password if authentication is required.")
            .Validate(options => options.Mode != EmailOptions.Resend ||
                (!string.IsNullOrWhiteSpace(options.ApiKey) &&
                    MailboxAddress.TryParse(options.From, out _) &&
                    Uri.TryCreate(options.ApiBaseUrl, UriKind.Absolute, out _)),
                "Configure Email:ApiKey, Email:From and a valid Email:ApiBaseUrl for Resend mode.")
            .ValidateOnStart();

        bool isResend = section["Mode"] == EmailOptions.Resend;
        bool isLiveEmail = section["Mode"] is EmailOptions.Smtp or EmailOptions.Resend;

        if (isResend)
        {
            services.AddHttpClient<IEmailSender, ResendEmailSender>();
        }
        else
        {
            services.AddSingleton<IEmailSender, SmtpEmailSender>();
        }

        services.AddScoped<IActivationGuideDelivery, ActivationGuideDelivery>();
        services.AddScoped<PaymentReceiptEmailJob>();
        bool enablePaymentJobs = configuration.GetValue<bool?>("PaymentJobs:Enabled") ?? !environment.IsDevelopment();
        bool enableCenterJobs = configuration.GetValue<bool?>("CenterJobs:Enabled") ?? !environment.IsDevelopment();
        services.AddScoped<NotificationEmailJob>();
        if (isLiveEmail || enablePaymentJobs || enableCenterJobs)
        {
            string connectionString = configuration.GetConnectionString("Default") ??
                throw new InvalidOperationException("The Default connection string is required for the email retry queue.");
            services.AddHangfire(config => config.UsePostgreSqlStorage(
                storage => storage.UseNpgsqlConnection(connectionString),
                new PostgreSqlStorageOptions
                {
                    QueuePollInterval = TimeSpan.FromSeconds(5)
                }));
            services.AddHangfireServer(options =>
            {
                options.WorkerCount = 2;
                options.ShutdownTimeout = TimeSpan.FromSeconds(10);
            });
        }
        if (isLiveEmail || ((enablePaymentJobs || enableCenterJobs) && section["Mode"] == EmailOptions.Pickup))
        {
            services.AddScoped<INotificationEmailQueue, HangfireNotificationEmailQueue>();
        }
        else
        {
            services.AddScoped<INotificationEmailQueue, LocalNotificationEmailQueue>();
        }

        if (isLiveEmail)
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
