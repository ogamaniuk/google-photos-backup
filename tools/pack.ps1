# Build the release zip: dist/photos-backup-extension-<version>.zip
$root = Split-Path $PSScriptRoot -Parent
$ext = Join-Path $root 'extension'
$version = (Get-Content (Join-Path $ext 'manifest.json') -Raw | ConvertFrom-Json).version
$stage = Join-Path $env:TEMP "photos-backup-extension-$version"
if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
Copy-Item $ext $stage -Recurse
Get-ChildItem $stage -Recurse -Filter '*-preview.html' | Remove-Item -Force
Copy-Item (Join-Path $root 'TESTING.md') $stage
$dist = Join-Path $root 'dist'
New-Item -ItemType Directory -Force $dist | Out-Null
$zip = Join-Path $dist "photos-backup-extension-$version.zip"
if (Test-Path $zip) { Remove-Item -Force $zip }
Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $zip
Remove-Item -Recurse -Force $stage
Get-Item $zip | Select-Object FullName, Length
