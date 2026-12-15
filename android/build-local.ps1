# 手机本地版打包（PowerShell 版，等价于 build-local.sh，主机上没有 bash）
$ErrorActionPreference = 'Stop'
$ROOT = 'E:\AI\fuyao-build'
$JAVA = "$ROOT\jdk-17.0.2\bin\java.exe"
$JAVAC = "$ROOT\jdk-17.0.2\bin\javac.exe"
$KEYTOOL = "$ROOT\jdk-17.0.2\bin\keytool.exe"
$BT = "$ROOT\sdk\build-tools\34.0.0"
$AJ = "$ROOT\sdk\platforms\android-34\android.jar"
$PY = 'C:\Users\m\AppData\Local\Programs\Python\Launcher\py.exe'
Set-Location "$ROOT\app"

if (Test-Path out) { Remove-Item out -Recurse -Force }
New-Item -ItemType Directory -Force -Path out\gen, out\classes, out\dex | Out-Null

Write-Host '[1/6] 编译资源'
& "$BT\aapt2.exe" compile --dir res -o out\res.zip
if ($LASTEXITCODE -ne 0) { throw 'aapt2 compile 失败' }

Write-Host '[2/6] 链接资源（含 assets）'
& "$BT\aapt2.exe" link -o out\base.apk -I $AJ --manifest AndroidManifest.xml -R out\res.zip --java out\gen --auto-add-overlay -A assets
if ($LASTEXITCODE -ne 0) { throw 'aapt2 link 失败' }

Write-Host '[3/6] 编译 Java'
$srcs = @(Get-ChildItem src -Recurse -Filter *.java | ForEach-Object { $_.FullName })
$rjava = @(Get-ChildItem out\gen -Recurse -Filter *.java | ForEach-Object { $_.FullName })
& $JAVAC -encoding UTF-8 -nowarn -source 8 -target 8 -bootclasspath $AJ -d out\classes @($rjava + $srcs)
if ($LASTEXITCODE -ne 0) { throw 'javac 失败' }

Write-Host '[4/6] dex'
$classes = @(Get-ChildItem out\classes -Recurse -Filter *.class | ForEach-Object { $_.FullName })
& $JAVA -cp "$BT\lib\d8.jar" com.android.tools.r8.D8 --release --min-api 21 --lib $AJ --output out\dex @classes
if ($LASTEXITCODE -ne 0) { throw 'd8 失败' }

Write-Host '[5/6] 打包 + 对齐'
& $PY -c @"
import zipfile
zin = zipfile.ZipFile('out/base.apk')
zout = zipfile.ZipFile('out/app-unsigned.apk', 'w')
for i in zin.infolist():
    data = zin.read(i.filename)
    zi = zipfile.ZipInfo(i.filename, i.date_time)
    zi.compress_type = i.compress_type
    zi.external_attr = i.external_attr
    zout.writestr(zi, data)
zin.close()
with open('out/dex/classes.dex', 'rb') as f:
    dex = f.read()
zi = zipfile.ZipInfo('classes.dex', (2026, 1, 1, 0, 0, 0))
zi.compress_type = zipfile.ZIP_DEFLATED
zout.writestr(zi, dex)
zout.close()
print('  classes.dex', len(dex), 'bytes')
"@
if ($LASTEXITCODE -ne 0) { throw 'zip 重写失败' }
& "$BT\zipalign.exe" -f 4 out\app-unsigned.apk out\app-aligned.apk
if ($LASTEXITCODE -ne 0) { throw 'zipalign 失败' }

Write-Host '[6/6] 签名'
& $JAVA -jar "$BT\lib\apksigner.jar" sign --ks debug.keystore --ks-pass pass:android --key-pass pass:android --out out\FuyaoHotLocal.apk out\app-aligned.apk
if ($LASTEXITCODE -ne 0) { throw 'apksigner 失败' }
Get-Item out\FuyaoHotLocal.apk | Select-Object FullName, Length, LastWriteTime | Format-List
