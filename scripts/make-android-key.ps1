# Makes the one key every Android release is signed with, and helps to store it
# as secrets on GitHub (see .github/workflows/release.yml). Android only
# installs an update that has the same key as the installed app.
#
#   .\scripts\make-android-key.ps1
#
# The key and its password stay in a folder outside the project. KEEP A COPY:
# without them no update for installed apps can be made any more. Run again, it
# keeps the existing key and only copies the values once more.
param(
	[string]$Folder = (Join-Path $env:USERPROFILE 'paint-android-key'),
	[string]$Repository = 'Mtothexmax/paint.svelte',
	# Only make the key: no clipboard, no browser.
	[switch]$KeyOnly
)
$ErrorActionPreference = 'Stop'

$key = Join-Path $Folder 'paint-release.jks'
$passwordFile = Join-Path $Folder 'password.txt'
$alias = 'paint'

if ((Test-Path $key) -ne (Test-Path $passwordFile)) {
	throw "Only one of the two files is in $Folder - both paint-release.jks and password.txt are needed. Nothing was changed."
}
if (Test-Path $key) {
	Write-Host "Using the existing key in $Folder"
} else {
	$keytool = if ($env:JAVA_HOME) { Join-Path $env:JAVA_HOME 'bin\keytool.exe' }
	if (-not $keytool -or -not (Test-Path $keytool)) { $keytool = (Get-Command keytool -ErrorAction Stop).Source }

	$bytes = New-Object byte[] 24
	$random = [Security.Cryptography.RandomNumberGenerator]::Create()
	$random.GetBytes($bytes)
	$random.Dispose()
	$password = -join ($bytes | ForEach-Object { $_.ToString('x2') })

	New-Item -ItemType Directory -Force $Folder | Out-Null
	$env:PAINT_KEY_PASSWORD = $password
	try {
		# keytool reports on stderr, which must not count as an error here.
		$ErrorActionPreference = 'Continue'
		& $keytool -genkeypair -keystore $key -storetype PKCS12 -storepass:env PAINT_KEY_PASSWORD -alias $alias `
			-keyalg RSA -keysize 4096 -validity 20000 -dname 'CN=Paint' 2>$null
		$failed = $LASTEXITCODE -ne 0
	} finally {
		$ErrorActionPreference = 'Stop'
		Remove-Item Env:\PAINT_KEY_PASSWORD
	}
	if ($failed -or -not (Test-Path $key)) { throw 'keytool could not make the key.' }
	[IO.File]::WriteAllText($passwordFile, $password)
	Write-Host "Key made in $Folder - keep a copy of this folder in a safe place."
}
if ($KeyOnly) { return }

Start-Process "https://github.com/$Repository/settings/secrets/actions/new"
$secrets = [ordered]@{
	ANDROID_KEYSTORE_BASE64   = [Convert]::ToBase64String([IO.File]::ReadAllBytes($key))
	ANDROID_KEYSTORE_PASSWORD = [IO.File]::ReadAllText($passwordFile).Trim()
	ANDROID_KEY_ALIAS         = $alias
}
Write-Host ''
Write-Host 'GitHub opens in the browser. Make three secrets there ("New repository secret"):'
foreach ($name in $secrets.Keys) {
	Set-Clipboard $secrets[$name]
	Write-Host ''
	Write-Host "  Name:   $name"
	Write-Host '  Secret: is in the clipboard, paste it with Ctrl+V'
	Read-Host '  Saved on GitHub? Then press Enter' | Out-Null
}
Set-Clipboard ' '
Write-Host ''
Write-Host 'Done. The next release build signs the Android app with this key.'
