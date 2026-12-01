# Build the tester zip: dist/photos-backup-extension-<version>.zip
$root = Split-Path $PSScriptRoot -Parent
$ext = Join-Path $root 'extension'
$version = (Get-Content (Join-Path $ext 'manifest.json') -Raw | ConvertFrom-Json).version
$stage = Join-Path $env:TEMP "photos-backup-extension-$version"
if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
New-Item -ItemType Directory $stage | Out-Null
Get-ChildItem $ext -File | Where-Object { $_.Name -notlike '*-preview.html' } | Copy-Item -Destination $stage
Copy-Item (Join-Path $root 'TESTING.md') $stage
$dist = Join-Path $root 'dist'
New-Item -ItemType Directory -Force $dist | Out-Null
$zip = Join-Path $dist "photos-backup-extension-$version.zip"
if (Test-Path $zip) { Remove-Item -Force $zip }
Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $zip
Remove-Item -Recurse -Force $stage
Get-Item $zip | Select-Object FullName, Length
