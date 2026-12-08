using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using SCMS.Business;
using SCMS.Business.Common.AI;
using SCMS.Business.Common.Exceptions;

namespace SCMS.Tests;

public class GeminiAiClientTests
{
    [Theory]
    [InlineData("Bơi lội", "SWIMMING", "sport = \"SWIMMING\" OR sport = \"GENERAL\"")]
    [InlineData("Yoga Cơ Bản", "YOGA", "sport = \"YOGA\" OR sport = \"GENERAL\"")]
    [InlineData("Bóng rổ", "BASKETBALL", "sport = \"BASKETBALL\" OR sport = \"GENERAL\"")]
    [InlineData("Bóng chuyền", "VOLLEYBALL", "sport = \"VOLLEYBALL\" OR sport = \"GENERAL\"")]
    [InlineData("Bóng bàn", "TABLE_TENNIS", "sport = \"TABLE_TENNIS\" OR sport = \"GENERAL\"")]
    [InlineData("Tennis", "TENNIS", "sport = \"TENNIS\" OR sport = \"GENERAL\"")]
    [InlineData("Gym & Thể hình", "GYM_STRENGTH", "sport = \"GYM_STRENGTH\" OR sport = \"GENERAL\"")]
    [InlineData("Cầu lông", "BADMINTON", "sport = \"BADMINTON\" OR sport = \"GENERAL\"")]
    [InlineData("Môn mới chưa có giáo trình", "GENERAL", "sport = \"GENERAL\"")]
    public void SportManualMapperBuildsExpectedMetadataFilter(string sportName, string expectedCode, string expectedFilter)
    {
        var (code, _) = SportManualMapper.Resolve(sportName);
        string filter = SportManualMapper.BuildMetadataFilter(code);

        Assert.Equal(expectedCode, code);
        Assert.Equal(expectedFilter, filter);
    }

    [Fact]
    public async Task GeminiAiClientSendsInteractionsRequestWithFileSearchAndParsesOutput()
    {
        string? capturedBody = null;
        string? capturedApiKey = null;
        string? capturedRevision = null;

        string innerJson = JsonSerializer.Serialize(new
        {
            exercises = new[]
            {
                new
                {
                    name = "Khởi động khớp vai và thở nước (Warm-up)",
                    setsReps = "10 phút",
                    difficulty = "Dễ",
                    notes = "Thở ra đều dưới nước trước khi tập kỹ thuật.",
                    sourceReference = "Special Olympics Swimming Coaching Guide 2020 - Warm-up"
                }
            }
        });

        string fakeGeminiResponse = JsonSerializer.Serialize(new
        {
            id = "int_test_123",
            status = "completed",
            steps = new object[]
            {
                new { type = "file_search_call" },
                new
                {
                    type = "model_output",
                    content = new[]
                    {
                        new { type = "text", text = innerJson }
                    }
                }
            }
        });

        var handler = new FakeHttpMessageHandler(async request =>
        {
            capturedApiKey = request.Headers.GetValues("x-goog-api-key").FirstOrDefault();
            capturedRevision = request.Headers.GetValues("Api-Revision").FirstOrDefault();
            capturedBody = await request.Content!.ReadAsStringAsync();

            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(fakeGeminiResponse, Encoding.UTF8, "application/json")
            };
        });

        var options = new GeminiOptions
        {
            ApiKey = "test-key-123",
            Model = "gemini-4-hydrogen",
            FileSearchStoreName = "fileSearchStores/kinetra-manuals-01",
            TimeoutSeconds = 30
        };

        var client = new GeminiAiClient(options, NullLogger<GeminiAiClient>.Instance, new HttpClient(handler));

        IReadOnlyList<AiExerciseSuggestion> result = await client.GenerateExercisesAsync(new AiExerciseRequest
        {
            SportName = "Bơi lội",
            Level = "BASIC",
            CourseSyllabus = "Buổi 1-3: Tập thở và nổi",
            LearningOutcomes = "Bơi ếch 25m",
            ExtraPrompt = "Học viên hơi sợ nước"
        });

        Assert.Equal("test-key-123", capturedApiKey);
        Assert.Equal("2026-05-20", capturedRevision);
        Assert.NotNull(capturedBody);

        using JsonDocument reqDoc = JsonDocument.Parse(capturedBody!);
        Assert.Equal("gemini-4-hydrogen", reqDoc.RootElement.GetProperty("model").GetString());
        Assert.False(reqDoc.RootElement.GetProperty("store").GetBoolean());
        Assert.Contains("fileSearchStores/kinetra-manuals-01", capturedBody);
        Assert.Contains("SWIMMING", capturedBody);

        Assert.Single(result);
        Assert.Equal("Khởi động khớp vai và thở nước (Warm-up)", result[0].Name);
        Assert.Equal("Dễ", result[0].Difficulty);
        Assert.Contains("Special Olympics Swimming", result[0].SourceReference);
    }

    [Fact]
    public void DependencyInjectionSelectsMockWhenApiKeyMissingAndGeminiWhenConfigured()
    {
        var emptyConfig = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ConnectionStrings:Default"] = "Host=localhost;Database=scms;Username=scms;Password=scms"
            })
            .Build();

        var servicesWithoutKey = new ServiceCollection();
        servicesWithoutKey.AddLogging();
        servicesWithoutKey.AddBusiness(emptyConfig);
        using ServiceProvider spWithoutKey = servicesWithoutKey.BuildServiceProvider();
        Assert.IsType<MockAiClient>(spWithoutKey.GetRequiredService<IAiClient>());

        var configuredConfig = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ConnectionStrings:Default"] = "Host=localhost;Database=scms;Username=scms;Password=scms",
                ["Gemini:ApiKey"] = "AIza-fake-test-key",
                ["Gemini:Model"] = "gemini-4-hydrogen",
                ["Gemini:FileSearchStoreName"] = "fileSearchStores/test-store"
            })
            .Build();

        var servicesWithKey = new ServiceCollection();
        servicesWithKey.AddLogging();
        servicesWithKey.AddBusiness(configuredConfig);
        using ServiceProvider spWithKey = servicesWithKey.BuildServiceProvider();
        Assert.IsType<GeminiAiClient>(spWithKey.GetRequiredService<IAiClient>());
    }

    [Fact]
    public async Task GeminiKnowledgeSyncServiceCreatesStoreUploadsPdfAndImportsWithMetadata()
    {
        string tempDir = Path.Combine(Path.GetTempPath(), $"scms-knowledge-test-{Guid.NewGuid():N}");
        Directory.CreateDirectory(tempDir);

        try
        {
            await File.WriteAllBytesAsync(Path.Combine(tempDir, "sample.pdf"), "%PDF-1.4\nhello"u8.ToArray());
            string manifestPath = Path.Combine(tempDir, "manifest.json");
            await File.WriteAllTextAsync(manifestPath, JsonSerializer.Serialize(new
            {
                documents = new[]
                {
                    new
                    {
                        sportCode = "YOGA",
                        organization = "Ministry of AYUSH",
                        title = "Common Yoga Protocol",
                        file = "sample.pdf"
                    }
                }
            }));

            var calls = new List<string>();
            string? capturedImportBody = null;

            var handler = new FakeHttpMessageHandler(async req =>
            {
                string url = req.RequestUri!.ToString();
                calls.Add($"{req.Method} {url}");

                if (url.EndsWith("/fileSearchStores"))
                {
                    return new HttpResponseMessage(HttpStatusCode.OK)
                    {
                        Content = new StringContent("{\"name\":\"fileSearchStores/store-99\"}", Encoding.UTF8, "application/json")
                    };
                }

                if (url.EndsWith("/upload/v1beta/files"))
                {
                    var resp = new HttpResponseMessage(HttpStatusCode.OK)
                    {
                        Content = new StringContent("{}", Encoding.UTF8, "application/json")
                    };
                    resp.Headers.Add("x-goog-upload-url", "https://upload.example.test/session-1");
                    return resp;
                }

                if (url == "https://upload.example.test/session-1")
                {
                    return new HttpResponseMessage(HttpStatusCode.OK)
                    {
                        Content = new StringContent("{\"file\":{\"name\":\"files/pdf-01\"}}", Encoding.UTF8, "application/json")
                    };
                }

                if (url.EndsWith(":importFile"))
                {
                    capturedImportBody = await req.Content!.ReadAsStringAsync();
                    return new HttpResponseMessage(HttpStatusCode.OK)
                    {
                        Content = new StringContent("{\"name\":\"fileSearchStores/store-99/operations/op-1\",\"done\":true}", Encoding.UTF8, "application/json")
                    };
                }

                return new HttpResponseMessage(HttpStatusCode.NotFound);
            });

            var options = new GeminiOptions { ApiKey = "test-key" };
            var sync = new GeminiKnowledgeSyncService(options, new HttpClient(handler));

            string storeName = await sync.SyncFromManifestAsync(manifestPath);

            Assert.Equal("fileSearchStores/store-99", storeName);
            Assert.Equal(4, calls.Count);
            Assert.NotNull(capturedImportBody);
            Assert.Contains("files/pdf-01", capturedImportBody);
            Assert.Contains("YOGA", capturedImportBody);
        }
        finally
        {
            Directory.Delete(tempDir, recursive: true);
        }
    }

    [Fact]
    public async Task GeminiAiClientRetriesOnceOnHttp429AndSucceeds()
    {
        int attempts = 0;
        string okJson = JsonSerializer.Serialize(new
        {
            steps = new[]
            {
                new
                {
                    type = "model_output",
                    content = new[]
                    {
                        new
                        {
                            type = "text",
                            text = JsonSerializer.Serialize(new
                            {
                                exercises = new[]
                                {
                                    new
                                    {
                                        name = "Khởi động Yoga",
                                        setsReps = "5 phút",
                                        difficulty = "Dễ",
                                        notes = "Thở đều",
                                        sourceReference = "Common Yoga Protocol"
                                    }
                                }
                            })
                        }
                    }
                }
            }
        });

        var handler = new FakeHttpMessageHandler(_ =>
        {
            attempts++;
            if (attempts == 1)
            {
                return Task.FromResult(new HttpResponseMessage(HttpStatusCode.TooManyRequests)
                {
                    Content = new StringContent("{\"error\":\"rate limit\"}", Encoding.UTF8, "application/json")
                });
            }

            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(okJson, Encoding.UTF8, "application/json")
            });
        });

        var options = new GeminiOptions
        {
            ApiKey = "test-key",
            MinDelayBetweenCallsSeconds = 0
        };
        var client = new GeminiAiClient(options, NullLogger<GeminiAiClient>.Instance, new HttpClient(handler));

        IReadOnlyList<AiExerciseSuggestion> result = await client.GenerateExercisesAsync(new AiExerciseRequest
        {
            SportName = "Yoga",
            Level = "BASIC"
        });

        Assert.Equal(2, attempts);
        Assert.Single(result);
    }

    [Fact]
    public async Task GeminiAiClientThrowsRateLimitExceptionWhenRetryAlsoReturns429()
    {
        int attempts = 0;
        var handler = new FakeHttpMessageHandler(_ =>
        {
            attempts++;
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.TooManyRequests)
            {
                Content = new StringContent("{\"error\":\"quota\"}", Encoding.UTF8, "application/json")
            });
        });

        var options = new GeminiOptions
        {
            ApiKey = "test-key",
            MinDelayBetweenCallsSeconds = 0
        };
        var client = new GeminiAiClient(options, NullLogger<GeminiAiClient>.Instance, new HttpClient(handler));

        RateLimitException ex = await Assert.ThrowsAsync<RateLimitException>(() =>
            client.GenerateExercisesAsync(new AiExerciseRequest { SportName = "Yoga", Level = "BASIC" }));

        Assert.Equal(2, attempts);
        Assert.Equal(429, ex.StatusCode);
        Assert.Equal("RATE_LIMIT_EXCEEDED", ex.Code);
    }

    [Fact]
    public async Task GeminiKnowledgeSyncServiceListsAndDeletesDocumentsAndStores()
    {
        var calls = new List<string>();
        var handler = new FakeHttpMessageHandler(req =>
        {
            calls.Add($"{req.Method} {req.RequestUri}");
            string url = req.RequestUri!.ToString();

            if (req.Method == HttpMethod.Get && url.EndsWith("/fileSearchStores"))
            {
                return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
                {
                    Content = new StringContent(
                        "{\"fileSearchStores\":[{\"name\":\"fileSearchStores/s1\",\"displayName\":\"Kinetra\"}]}",
                        Encoding.UTF8,
                        "application/json")
                });
            }

            if (req.Method == HttpMethod.Get && url.Contains("/documents"))
            {
                return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
                {
                    Content = new StringContent(
                        "{\"documents\":[{\"name\":\"fileSearchStores/s1/documents/d1\",\"displayName\":\"Yoga\",\"state\":\"STATE_ACTIVE\",\"customMetadata\":[{\"key\":\"sport\",\"stringValue\":\"YOGA\"}]}]}",
                        Encoding.UTF8,
                        "application/json")
                });
            }

            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent("{}", Encoding.UTF8, "application/json")
            });
        });

        var sync = new GeminiKnowledgeSyncService(new GeminiOptions { ApiKey = "test-key" }, new HttpClient(handler));

        var stores = await sync.ListStoresAsync();
        Assert.Single(stores);
        Assert.Equal("fileSearchStores/s1", stores[0].Name);

        var docs = await sync.ListStoreDocumentsAsync("fileSearchStores/s1");
        Assert.Single(docs);
        Assert.Equal("fileSearchStores/s1/documents/d1", docs[0].Name);
        Assert.Equal("YOGA", docs[0].SportCode);

        await sync.DeleteDocumentAsync("fileSearchStores/s1/documents/d1");
        await sync.DeleteStoreAsync("fileSearchStores/s1");

        Assert.Contains(calls, c => c.StartsWith("DELETE ") && c.Contains("documents/d1?force=true"));
        Assert.Contains(calls, c => c.StartsWith("DELETE ") && c.Contains("fileSearchStores/s1?force=true"));
    }

    [Fact]
    public async Task GeminiAiClientRetriesOnceOnHttp503AndSucceeds()
    {
        int attempts = 0;
        var handler = new FakeHttpMessageHandler(_ =>
        {
            attempts++;
            if (attempts == 1)
            {
                return Task.FromResult(new HttpResponseMessage(HttpStatusCode.ServiceUnavailable)
                {
                    Content = new StringContent("{\"error\":\"overloaded\"}", Encoding.UTF8, "application/json")
                });
            }

            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(BuildOkResponse(), Encoding.UTF8, "application/json")
            });
        });

        var options = new GeminiOptions { ApiKey = "test-key", MinDelayBetweenCallsSeconds = 0 };
        var client = new GeminiAiClient(options, NullLogger<GeminiAiClient>.Instance, new HttpClient(handler));

        IReadOnlyList<AiExerciseSuggestion> result = await client.GenerateExercisesAsync(new AiExerciseRequest
        {
            SportName = "Yoga",
            Level = "BASIC"
        });

        Assert.Equal(2, attempts);
        Assert.Single(result);
    }

    [Fact]
    public async Task GeminiAiClientThrowsServiceUnavailableWhenRetryAlsoReturns503()
    {
        int attempts = 0;
        var handler = new FakeHttpMessageHandler(_ =>
        {
            attempts++;
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.ServiceUnavailable)
            {
                Content = new StringContent("{\"error\":\"overloaded\"}", Encoding.UTF8, "application/json")
            });
        });

        var options = new GeminiOptions { ApiKey = "test-key", MinDelayBetweenCallsSeconds = 0 };
        var client = new GeminiAiClient(options, NullLogger<GeminiAiClient>.Instance, new HttpClient(handler));

        ServiceUnavailableException ex = await Assert.ThrowsAsync<ServiceUnavailableException>(() =>
            client.GenerateExercisesAsync(new AiExerciseRequest { SportName = "Yoga", Level = "BASIC" }));

        Assert.Equal(2, attempts);
        Assert.Equal(503, ex.StatusCode);
        Assert.Equal("AI_UNAVAILABLE", ex.Code);
        Assert.Contains("không bị trừ", ex.Message);
    }

    [Fact]
    public void BuildUserPromptIncludesMemberHistoryAndBodyMetrics()
    {
        var request = new AiExerciseRequest
        {
            SportName = "Bơi lội",
            Level = "BASIC",
            TrainingGoal = "Tăng sức bền",
            RecentSessions =
            [
                new AiSessionHistoryItem { SeqNo = 4, AttendanceStatus = "PRESENT", CompletionLevel = 3, Note = "Thở chưa đều" },
                new AiSessionHistoryItem { SeqNo = 5, AttendanceStatus = "ABSENT" }
            ],
            LatestBodyMetrics = new AiBodyMetrics
            {
                WeightKg = 62.5m,
                HeightCm = 165m,
                Bmi = 23m,
                BodyFatPct = 24.5m,
                SkeletalMuscleKg = 26.8m,
                WaistCm = 72m
            }
        };

        string prompt = GeminiAiClient.BuildUserPrompt(request, "Swimming");

        Assert.Contains("Session 4: attendance PRESENT, completion level 3/5, coach note: Thở chưa đều", prompt);
        Assert.Contains("Session 5: attendance ABSENT, completion level not recorded", prompt);
        Assert.Contains("weight 62.5 kg", prompt);
        Assert.Contains("height 165 cm", prompt);
        Assert.Contains("BMI 23", prompt);
        Assert.Contains("body fat 24.5 %", prompt);
        Assert.Contains("skeletal muscle 26.8 kg", prompt);
        Assert.Contains("waist 72 cm", prompt);
        Assert.DoesNotContain("Class summary", prompt);
    }

    [Fact]
    public void BuildUserPromptIncludesClassSummaryOnlyWhenSessionsExist()
    {
        var withSummary = new AiExerciseRequest
        {
            SportName = "Yoga",
            Level = "BASIC",
            ClassSummary = new AiClassTrainingSummary
            {
                SessionsConsidered = 5,
                AttendanceRatePercent = 86.7m,
                AverageCompletionLevel = 3.8m
            }
        };
        var emptySummary = new AiExerciseRequest
        {
            SportName = "Yoga",
            Level = "BASIC",
            ClassSummary = new AiClassTrainingSummary { SessionsConsidered = 0 }
        };

        string prompt = GeminiAiClient.BuildUserPrompt(withSummary, "Yoga");
        string emptyPrompt = GeminiAiClient.BuildUserPrompt(emptySummary, "Yoga");

        Assert.Contains("Class summary of the last 5 sessions: attendance rate 86.7%, average completion level 3.8/5", prompt);
        Assert.DoesNotContain("Recent training history", prompt);
        Assert.DoesNotContain("Latest body measurement", prompt);
        Assert.DoesNotContain("Class summary", emptyPrompt);
    }

    private static string BuildOkResponse()
    {
        return JsonSerializer.Serialize(new
        {
            steps = new[]
            {
                new
                {
                    type = "model_output",
                    content = new[]
                    {
                        new
                        {
                            type = "text",
                            text = JsonSerializer.Serialize(new
                            {
                                exercises = new[]
                                {
                                    new
                                    {
                                        name = "Khởi động Yoga",
                                        setsReps = "5 phút",
                                        difficulty = "Dễ",
                                        notes = "Thở đều",
                                        sourceReference = "Common Yoga Protocol"
                                    }
                                }
                            })
                        }
                    }
                }
            }
        });
    }

    private sealed class FakeHttpMessageHandler : HttpMessageHandler
    {
        private readonly Func<HttpRequestMessage, Task<HttpResponseMessage>> _responder;

        public FakeHttpMessageHandler(Func<HttpRequestMessage, Task<HttpResponseMessage>> responder)
        {
            _responder = responder;
        }

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            return _responder(request);
        }
    }
}
