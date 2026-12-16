#requires -Version 5.1
# Run from Windows PowerShell with the SCMS API already listening on port 5012.
# Keep this window open after registration. Press Ctrl+C to stop this tunnel.
[CmdletBinding()]
param(
    [switch]$CheckOnly,
    # Existing HTTPS tunnel to the webhook relay on 127.0.0.1:15432.
    [uri]$PublicOrigin,
    [int]$BackendProcessId
)

$ErrorActionPreference = 'Stop'
$backendProcess = if ($BackendProcessId) { Get-Process -Id $BackendProcessId }
function Wait-WebhookInterval([int]$seconds) {
    if (!$backendProcess) { Start-Sleep -Seconds $seconds; return }
    if ($backendProcess.WaitForExit($seconds * 1000)) {
        throw 'The backend stopped. Closing its local webhook helper.'
    }
}
$repoRoot = (Get-Item -LiteralPath $PSScriptRoot).Parent.Parent.FullName
$runtime = Join-Path $repoRoot '.local\payos-webhook'
[void][IO.Directory]::CreateDirectory($runtime)
$relayScript = Join-Path $repoRoot 'scripts\payos-webhook-relay.cjs'
$localSettings = Join-Path $repoRoot 'backend\src\SCMS.Api\appsettings.Local.json'
$localPayOs = if (Test-Path -LiteralPath $localSettings) {
    (Get-Content -LiteralPath $localSettings -Raw -Encoding UTF8 | ConvertFrom-Json).PayOs
}
function Get-PayOsSetting([string]$name) {
    $value = [Environment]::GetEnvironmentVariable("PayOs__$name")
    if ($null -ne $value) { return $value }
    return $localPayOs.$name
}
$clientId = Get-PayOsSetting 'ClientId'
$apiKey = Get-PayOsSetting 'ApiKey'
if ((Get-PayOsSetting 'Mode') -ne 'PayOs' -or !$clientId -or !$apiKey) {
    throw 'Set PayOs Mode, ClientId and ApiKey in appsettings.Local.json or PayOs__ environment variables.'
}
$node = (Get-Command node.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
if ($PublicOrigin) {
    if (!$PublicOrigin.IsAbsoluteUri -or $PublicOrigin.Scheme -ne 'https' -or $PublicOrigin.UserInfo -or
        $PublicOrigin.AbsolutePath -ne '/' -or $PublicOrigin.Query -or $PublicOrigin.Fragment) {
        throw '-PublicOrigin must be an HTTPS origin without credentials, path, query or fragment.'
    }
} else {
    $cloudflared = Join-Path $runtime 'cloudflared.exe'
    if (!(Test-Path -LiteralPath $cloudflared -PathType Leaf)) {
        $cloudflared = (Get-Command cloudflared.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
    }
}
try {
    $null = Invoke-WebRequest 'http://127.0.0.1:5012/health/ready' -UseBasicParsing -TimeoutSec 5
} catch { throw 'SCMS API is not ready. Start the backend on localhost:5012 first.' }
Add-Type -AssemblyName System.Net.Http
$handler = [System.Net.Http.HttpClientHandler]::new()
$handler.AllowAutoRedirect = $false
$http = [System.Net.Http.HttpClient]::new($handler)
$http.Timeout = [TimeSpan]::FromSeconds(5)
$route = '/api/webhooks/vietqr'
function Test-WebhookRelay([string]$origin) {
    # Unsigned empty JSON must be rejected. The relay must hide all other routes.
    $body = [System.Net.Http.StringContent]::new('{}', [Text.Encoding]::UTF8, 'application/json')
    $bad = $other = $null
    $stage = 'POST webhook'
    try {
        $bad = $http.PostAsync("$origin$route", $body).GetAwaiter().GetResult()
        $stage = 'GET health'
        $other = $http.GetAsync("$origin/health/ready").GetAwaiter().GetResult()
        $script:probeResult = "POST HTTP $([int]$bad.StatusCode), GET HTTP $([int]$other.StatusCode)"
        return ([int]$bad.StatusCode -eq 400 -and [int]$other.StatusCode -eq 404 -and
            ($bad.Content.ReadAsStringAsync().Result | ConvertFrom-Json).success -eq $false)
    } catch {
        $script:probeResult = "$stage failed: $($_.Exception.GetBaseException().Message)"
        return $false
    }
    finally {
        if ($bad) { $bad.Dispose() }
        if ($other) { $other.Dispose() }
        $body.Dispose()
    }
}

function Get-ExistingTunnelOrigin {
    $tunnels = @(Get-CimInstance Win32_Process -Filter "Name='cloudflared.exe'" | Where-Object {
        $_.CommandLine -match '(?:^|\s)--url(?:=|\s+)"?http://127\.0\.0\.1:15432/?"?(?=\s|$)'
    })
    if (!$tunnels.Count) { return }
    if ($tunnels.Count -gt 1) { throw 'Multiple SCMS tunnels are running. Keep only the intended tunnel and retry.' }
    $sockets = Get-NetTCPConnection -State Listen -OwningProcess $tunnels[0].ProcessId -ErrorAction SilentlyContinue
    foreach ($socket in ($sockets | Where-Object LocalAddress -eq '127.0.0.1')) {
        try {
            $info = Invoke-RestMethod "http://127.0.0.1:$($socket.LocalPort)/quicktunnel" -MaximumRedirection 0 -TimeoutSec 2
            if ($info.hostname -match '^[a-z0-9-]+\.trycloudflare\.com\z') { return "https://$($info.hostname)" }
        } catch { continue }
    }
    throw 'An SCMS tunnel is running but its public hostname could not be verified.'
}

$relay = $tunnel = $null
try {
    $public = if ($PublicOrigin) { $PublicOrigin.GetLeftPart([UriPartial]::Authority) } else { Get-ExistingTunnelOrigin }
    if ($CheckOnly) {
        if ($public) {
            if (!(Test-WebhookRelay $public)) { throw 'The existing public webhook is not reachable.' }
            Write-Output "Existing public webhook verified: $public$route"
        }
        Write-Output 'Local API, configuration and tunnel tools are ready. Registration was skipped.'
        return
    }
    $listener = Get-NetTCPConnection -State Listen -LocalPort 15432 -ErrorAction SilentlyContinue
    if ($listener) {
        $owner = Get-CimInstance Win32_Process -Filter "ProcessId=$($listener[0].OwningProcess)"
        $legacyRelay = Join-Path $runtime 'relay.cjs'
        if (@($listener).Count -ne 1 -or $listener.LocalAddress -ne '127.0.0.1' -or
            $owner.Name -ne 'node.exe' -or !$owner.CommandLine -or
            !($owner.CommandLine.Contains($relayScript) -or $owner.CommandLine.Contains($legacyRelay))) {
            throw 'Port 15432 is occupied by another service.'
        }
    } else {
        $relay = Start-Process -FilePath $node -ArgumentList ('"{0}"' -f $relayScript) -PassThru -WindowStyle Hidden
    }
    $origin = 'http://127.0.0.1:15432'
    $until = [DateTime]::UtcNow.AddSeconds(10)
    while (!(Test-WebhookRelay $origin)) {
        if (($relay -and $relay.HasExited) -or [DateTime]::UtcNow -gt $until) { throw 'Local webhook relay is unavailable.' }
        Start-Sleep -Milliseconds 300
    }
    $retryDelays = @(30, 60, 120)
    for ($attempt = 0; !$public; $attempt++) {
        $null = New-Item -ItemType Directory -Path $runtime -Force
        $log = Join-Path $runtime ("tunnel-{0}.log" -f [guid]::NewGuid().ToString('N'))
        $tunnel = Start-Process -FilePath $cloudflared -WindowStyle Hidden -PassThru -RedirectStandardError $log -ArgumentList @(
            'tunnel', '--no-autoupdate', '--protocol', 'http2', '--url', $origin
        )
        $until = [DateTime]::UtcNow.AddSeconds(150)
        $probeResult = 'Waiting for tunnel connection'
        $lastFailure = $null
        do {
            $messages = [string](Get-Content -LiteralPath $log -Raw -ErrorAction SilentlyContinue)
            if ($tunnel.HasExited) {
                $tunnel.WaitForExit()
                $messages = [string](Get-Content -LiteralPath $log -Raw)
                if ($messages -notmatch '(?im)quick tunnel provisioning failed with status 429\b') {
                    throw "Cloudflare Tunnel stopped. See $log"
                }
                $tunnel.Dispose()
                $tunnel = $null
                $public = $null
                if ($attempt -ge $retryDelays.Count) {
                    throw 'Cloudflare returned 429 on the last attempt. Use -PublicOrigin with your existing HTTPS tunnel to 127.0.0.1:15432, or run again later. payOS registration was skipped.'
                }
                $delay = $retryDelays[$attempt]
                if ($messages -match '(?im)Retry-After:\s*(\d+)\b') { $delay = [Math]::Max($delay, [int]$Matches[1]) }
                Write-Warning "Cloudflare returned 429. Retrying in $delay seconds (Ctrl+C to stop)."
                Wait-WebhookInterval $delay
                $public = Get-ExistingTunnelOrigin
                break
            }
            $candidate = [regex]::Match($messages, 'https://[a-z0-9-]+\.trycloudflare\.com\b').Value
            $waitingForDns = $false
            if ($candidate -and $messages.Contains('Registered tunnel connection')) {
                # The connector can be online before the public hostname exists.
                try {
                    $null = [System.Net.Dns]::GetHostAddresses(([uri]$candidate).Host)
                } catch [System.Net.Sockets.SocketException] {
                    $waitingForDns = $true
                    $probeResult = 'Waiting for public DNS'
                }
                if (!$waitingForDns -and (Test-WebhookRelay $candidate)) {
                    $public = $candidate
                    break
                }
            }
            if ($candidate -and $probeResult -ne $lastFailure) {
                Write-Output "Public webhook probe: $probeResult"
                $lastFailure = $probeResult
            }
            if ([DateTime]::UtcNow -gt $until) {
                if (!$waitingForDns -or $attempt -ge $retryDelays.Count) {
                    throw "Public webhook did not become reachable ($probeResult). See $log"
                }
                if (!$tunnel.HasExited) { $tunnel.Kill() }
                $tunnel.WaitForExit()
                $tunnel.Dispose()
                $tunnel = $null
                $delay = $retryDelays[$attempt]
                Write-Warning "Tunnel DNS still unavailable. Retrying with a new tunnel in $delay seconds."
                Wait-WebhookInterval $delay
                $public = Get-ExistingTunnelOrigin
                break
            }
            Wait-WebhookInterval 5
        } while ($true)
    }
    if (!$tunnel) {
        if (!(Test-WebhookRelay $public)) { throw 'The existing public webhook is not reachable via the SCMS relay.' }
        Write-Output "Reusing the running SCMS tunnel: $public"
    }

    $url = "$public$route"
    $reply = Invoke-RestMethod -Uri 'https://api-merchant.payos.vn/confirm-webhook' -Method Post -MaximumRedirection 0 -TimeoutSec 30 -ContentType 'application/json' -Headers @{
        'x-client-id' = $clientId
        'x-api-key' = $apiKey
    } -Body (@{ webhookUrl = $url } | ConvertTo-Json -Compress)
    if ($reply.code -cne '00' -or $reply.data.webhookUrl -cne $url) { throw "payOS did not confirm the URL (code $($reply.code))." }
    Write-Output "payOS confirmed (00): $url"
    if ($BackendProcessId) {
        [pscustomobject]@{
            confirmedAt = [DateTimeOffset]::Now.ToString('o')
            backendProcessId = $BackendProcessId
            code = $reply.code
            webhookUrl = $url
        } | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $runtime 'last-confirmed.json') -Encoding UTF8
    }
    if (!$tunnel -and !$relay) {
        Write-Output 'Keep the original tunnel and SCMS backend running.'
        return
    }
    Write-Output 'Keep this window and the SCMS backend running. Press Ctrl+C to stop.'
    while (!($tunnel -and $tunnel.HasExited) -and !($relay -and $relay.HasExited)) { Wait-WebhookInterval 1 }
    throw 'The webhook tunnel or relay stopped. Run the script again to register a new URL.'
} finally {
    foreach ($child in @($tunnel, $relay)) {
        if ($child -and !$child.HasExited) { $child.Kill(); $child.WaitForExit() }
    }
    $http.Dispose()
}
