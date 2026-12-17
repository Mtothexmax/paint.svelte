# Makes the one key every Android release is signed with, and stores it as
# secrets on GitHub (see .github/workflows/release.yml). Android only
# installs an update that has the same key as the installed app.
#
#   .\scripts\make-android-key.ps1 -Backup E:\paint-android-key
#
# The key and its password stay in a folder outside the project. KEEP A COPY:
# without them no update for installed apps can be made any more. Run again, it
# keeps the existing key and only stores the values once more.
#
# Needs GitHub's own program gh: installed with winget when it is missing, and
# signed in once in the browser.
param(
	[string]$Folder = (Join-Path $env:USERPROFILE 'paint-android-key'),
	[string]$Repository = 'Mtothexmax/paint.svelte',
	# Folder for a copy of the key and its password, on another disk.
	[string]$Backup,
	# Only make the key, do not store it on GitHub.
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
if ($Backup) {
	New-Item -ItemType Directory -Force $Backup | Out-Null
	foreach ($file in $key, $passwordFile) {
		$copy = Join-Path $Backup (Split-Path $file -Leaf)
		$same = { (Get-FileHash $file).Hash -eq (Get-FileHash $copy).Hash }
		if (-not (Test-Path $copy)) { Copy-Item $file $copy }
		elseif (-not (& $same)) { throw "$copy belongs to another key. It was not overwritten." }
		if (-not (& $same)) { throw "The copy $copy is damaged." }
	}
	Write-Host "Copy checked in $Backup"
}
if ($KeyOnly) { return }

function Find-Gh {
	$found = Get-Command gh -ErrorAction SilentlyContinue
	if ($found) { return $found.Source }
	# Just installed: not in the PATH of this window yet.
	$installed = Join-Path $env:ProgramFiles 'GitHub CLI\gh.exe'
	if (Test-Path $installed) { return $installed }
}
$gh = Find-Gh
if (-not $gh) {
	Write-Host 'Installing the GitHub program gh ...'
	winget install --id GitHub.cli --exact --source winget
	$gh = Find-Gh
	if (-not $gh) { throw 'gh was not installed. The key is made; run this script again to store it.' }
}

# gh writes to stderr, which must not count as an error here.
$ErrorActionPreference = 'Continue'
& $gh auth status --hostname github.com 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) {
	& $gh auth login --hostname github.com --git-protocol https --web
	if ($LASTEXITCODE -ne 0) { throw 'Not signed in to GitHub. The key is made; run this script again to store it.' }
}

# Through the pipe, so no value shows up in a command line. Without a BOM.
$OutputEncoding = New-Object Text.ASCIIEncoding
$secrets = [ordered]@{
	ANDROID_KEYSTORE_BASE64   = [Convert]::ToBase64String([IO.File]::ReadAllBytes($key))
	ANDROID_KEYSTORE_PASSWORD = [IO.File]::ReadAllText($passwordFile).Trim()
	ANDROID_KEY_ALIAS         = $alias
}
foreach ($name in $secrets.Keys) {
	$secrets[$name] | & $gh secret set $name --repo $Repository
	if ($LASTEXITCODE -ne 0) { throw "GitHub did not take $name. Run this script again." }
}
Write-Host ''
Write-Host 'Done. The next release build signs the Android app with this key.'
if (-not $Backup) { Write-Host "Now copy the folder $Folder to a safe place (USB stick, password manager)." }
