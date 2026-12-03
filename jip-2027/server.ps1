<#
  SISTEMA JIP 2027 — SERVIDOR LOCAL POWERSHELL (ZERO DEPENDÊNCIAS)
  Alternativa nativa para Windows quando Node.js não está instalado.
  Serve todos os arquivos estáticos PWA e sincronização em tempo real via /api/state e /api/sync.
#>
param(
  [int]$Port = 8086
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$DataDir = Join-Path $Root "data"
$StateFile = Join-Path $DataDir "jip2027-cloud-state.json"

if (-not (Test-Path $DataDir)) {
  New-Item -ItemType Directory -Path $DataDir | Out-Null
}

if (-not (Test-Path $StateFile)) {
  '{"version":0,"updatedAt":null,"snapshot":null,"liveState":null,"lastEvent":null}' | Set-Content -Path $StateFile -Encoding UTF8
}

$MimeMap = @{
  ".html" = "text/html; charset=utf-8"
  ".js"   = "application/javascript; charset=utf-8"
  ".css"  = "text/css; charset=utf-8"
  ".json" = "application/json; charset=utf-8"
  ".svg"  = "image/svg+xml"
  ".png"  = "image/png"
  ".jpg"  = "image/jpeg"
  ".ico"  = "image/x-icon"
  ".txt"  = "text/plain; charset=utf-8"
}

$listener = New-Object System.Net.HttpListener
$prefixLocal = "http://localhost:$Port/"
$listener.Prefixes.Add($prefixLocal)

try {
  $listener.Start()
} catch {
  Write-Host "[ERRO] Não foi possível iniciar na porta $Port. Verifique se outra instância já está rodando." -ForegroundColor Red
  exit 1
}

Write-Host "==============================================================" -ForegroundColor Cyan
Write-Host "  SISTEMA JIP 2027 — SERVIDOR LOCAL (POWERSHELL HTTP SYNC)" -ForegroundColor Yellow
Write-Host "==============================================================" -ForegroundColor Cyan
Write-Host "  Hub Principal:  http://localhost:$Port/index.html" -ForegroundColor Green
Write-Host "  Painel Árbitro: http://localhost:$Port/painel.html" -ForegroundColor Green
Write-Host "  Modo Telão:     http://localhost:$Port/telao.html" -ForegroundColor Green
Write-Host "  Pressione CTRL+C para encerrar." -ForegroundColor Gray
Write-Host "==============================================================" -ForegroundColor Cyan

try {
  while ($listener.IsListening) {
    $context = $listener.GetContext()
    $req = $context.Request
    $res = $context.Response
    $res.Headers.Add("Access-Control-Allow-Origin", "*")
    $res.Headers.Add("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
    $res.Headers.Add("Access-Control-Allow-Headers", "Content-Type")

    if ($req.HttpMethod -eq "OPTIONS") {
      $res.StatusCode = 204
      $res.Close()
      continue
    }

    $path = [System.Uri]::UnescapeDataString($req.Url.AbsolutePath)

    if ($path -eq "/api/health") {
      $json = '{"ok":true,"app":"Sistema JIP 2027","mode":"powershell-http"}'
      $buf = [System.Text.Encoding]::UTF8.GetBytes($json)
      $res.ContentType = "application/json; charset=utf-8"
      $res.ContentLength64 = $buf.Length
      $res.OutputStream.Write($buf, 0, $buf.Length)
      $res.Close()
      continue
    }

    if ($path -eq "/api/state" -and $req.HttpMethod -eq "GET") {
      $json = Get-Content -Path $StateFile -Raw -Encoding UTF8
      $buf = [System.Text.Encoding]::UTF8.GetBytes($json)
      $res.ContentType = "application/json; charset=utf-8"
      $res.Headers.Add("Cache-Control", "no-store")
      $res.ContentLength64 = $buf.Length
      $res.OutputStream.Write($buf, 0, $buf.Length)
      $res.Close()
      continue
    }

    if ($path -eq "/api/sync" -and $req.HttpMethod -eq "POST") {
      $reader = New-Object System.IO.StreamReader($req.InputStream, [System.Text.Encoding]::UTF8)
      $bodyRaw = $reader.ReadToEnd()
      $reader.Close()
      try {
        $incoming = $bodyRaw | ConvertFrom-Json
        $current = (Get-Content -Path $StateFile -Raw -Encoding UTF8) | ConvertFrom-Json
        $ver = [int]($current.version) + 1
        $newState = [PSCustomObject]@{
          version   = $ver
          updatedAt = (Get-Date).ToUniversalTime().ToString("o")
          snapshot  = if ($null -ne $incoming.snapshot) { $incoming.snapshot } else { $current.snapshot }
          liveState = if ($null -ne $incoming.liveState) { $incoming.liveState } else { $current.liveState }
          lastEvent = if ($null -ne $incoming.payload) { $incoming.payload } else { $current.lastEvent }
        }
        $newState | ConvertTo-Json -Depth 15 -Compress | Set-Content -Path $StateFile -Encoding UTF8
        $respJson = "{`"ok`":true,`"version`":$ver}"
        $buf = [System.Text.Encoding]::UTF8.GetBytes($respJson)
        $res.StatusCode = 200
        $res.ContentType = "application/json; charset=utf-8"
        $res.ContentLength64 = $buf.Length
        $res.OutputStream.Write($buf, 0, $buf.Length)
      } catch {
        $errJson = '{"ok":false,"error":"JSON inválido"}'
        $buf = [System.Text.Encoding]::UTF8.GetBytes($errJson)
        $res.StatusCode = 400
        $res.ContentType = "application/json; charset=utf-8"
        $res.ContentLength64 = $buf.Length
        $res.OutputStream.Write($buf, 0, $buf.Length)
      }
      $res.Close()
      continue
    }

    if ($path -eq "/") { $path = "/index.html" }
    $rel = $path.TrimStart("/").Replace("/", "\")
    $fullPath = [System.IO.Path]::GetFullPath((Join-Path $Root $rel))

    if (-not $fullPath.StartsWith($Root) -or -not (Test-Path $fullPath -PathType Leaf)) {
      $res.StatusCode = 404
      $buf = [System.Text.Encoding]::UTF8.GetBytes("404 - Arquivo não encontrado: $path")
      $res.ContentType = "text/plain; charset=utf-8"
      $res.OutputStream.Write($buf, 0, $buf.Length)
      $res.Close()
      continue
    }

    $ext = [System.IO.Path]::GetExtension($fullPath).ToLower()
    $res.ContentType = if ($MimeMap.ContainsKey($ext)) { $MimeMap[$ext] } else { "application/octet-stream" }
    $bytes = [System.IO.File]::ReadAllBytes($fullPath)
    $res.ContentLength64 = $bytes.Length
    $res.OutputStream.Write($bytes, 0, $bytes.Length)
    $res.Close()
  }
} finally {
  $listener.Stop()
  $listener.Close()
}
