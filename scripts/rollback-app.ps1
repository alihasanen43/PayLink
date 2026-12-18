param(
  [Parameter(Mandatory = $true)]
  [string] $PreviousTag,
  [switch] $IncludeBillers
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$previousImageTag = $env:PAYLINK_IMAGE_TAG
Push-Location $root
try {
  docker image inspect "paylink:$PreviousTag" | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "The previous image paylink:$PreviousTag is unavailable." }
  $env:PAYLINK_IMAGE_TAG = $PreviousTag
  $composeArgs = @('compose', '-f', 'docker-compose.yml')
  if ($IncludeBillers) { $composeArgs += @('-f', 'docker-compose.billers.yml') }
  docker @composeArgs up -d --no-build --pull never --wait --wait-timeout 120 app worker
  if ($LASTEXITCODE -ne 0) { throw 'The previous application did not become healthy.' }
  docker @composeArgs ps
} finally {
  $env:PAYLINK_IMAGE_TAG = $previousImageTag
  Pop-Location
}
