# 创建 Release v13.7.21 并上传 APK / EXE
$ErrorActionPreference = 'Stop'
$repo = 'DZM520/ths-fupangongju-fuyao-24h'

$src = @'
using System;
using System.Runtime.InteropServices;
public static class CredRel21 {
    [DllImport("advapi32.dll", SetLastError=true, CharSet=CharSet.Unicode)]
    static extern bool CredReadW(string target, int type, int flags, out IntPtr credential);
    [DllImport("advapi32.dll")] static extern void CredFree(IntPtr cred);
    [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)]
    struct CREDENTIAL { public int Flags; public int Type; public string TargetName; public string Comment;
        public System.Runtime.InteropServices.ComTypes.FILETIME LastWritten;
        public int CredentialBlobSize; public IntPtr CredentialBlob; public int Persist;
        public int AttributeCount; public IntPtr Attributes; public string TargetAlias; public string UserName; }
    public static string Get(string t){ IntPtr p; if(!CredReadW(t,1,0,out p)) return null;
        var c=(CREDENTIAL)Marshal.PtrToStructure(p,typeof(CREDENTIAL));
        var s=Marshal.PtrToStringUni(c.CredentialBlob,c.CredentialBlobSize/2); CredFree(p); return s; }
}
'@
if (-not ('CredRel21' -as [type])) { Add-Type -TypeDefinition $src -Language CSharp }
$tok = [CredRel21]::Get('git:https://github.com')
if (-not $tok) { throw '读取 GitHub 凭据失败' }
$utf8 = New-Object System.Text.UTF8Encoding($false)

$body = @{
  tag_name = 'v13.7.21'
  name = 'v13.7.21'
  target_commitish = 'main'
  body = @"
## 13.7.21

**高频页「按上榜」口径修正**

- 原来「按上榜」数的是**整张 100 名榜**的出现档数，没按顶部「前 N 名」过滤。170 档的区间里，前 20 只全是 170 档并列，排序实际上靠「最好名次」兜底，看起来像按名次排而不是按上榜次数
- 现在只数**进顶部「前N名」的档数**：超出阈值的名次照实画在序列里，但灰显、不计入
- 举例（2026-11-02 00:00 → 11-09 23:59，170 档，前 20 名）：修前 367 只全并列 170；修后 94 只，东方海洋 170 / 襄阳轴承 170 / 阳光照明 164 / 九阳股份 161 / 中际旭创 155 …
- 「按前1名」口径不变，仍是进前 1 的档数
- 列表说明行补注「超出前N名的名次灰显不计」

**电脑端 / 网页版**
- 同一套 `freq.js` 生效，刷新页面即可；service worker 缓存名升到 `fuyao-hot-v13.7.21`

**安卓**
- 仍然只保留 24h 一页（上一版已裁），包体 1,686,620 B，版本号 13.7.21 / versionCode 130721

**iOS**
- 已下线，本次不下发
"@
  draft = $false
  prerelease = $false
}
$json = $body | ConvertTo-Json -Compress
$tmp = Join-Path $env:TEMP 'rel21.json'
[IO.File]::WriteAllText($tmp, $json, $utf8)
$resp = & curl.exe -sS -X POST -H "Authorization: Bearer $tok" -H "User-Agent: fuyao" -H "Accept: application/vnd.github+json" --data-binary "@$tmp" "https://api.github.com/repos/$repo/releases"
$rel = $resp | ConvertFrom-Json
"release id=$($rel.id) tag=$($rel.tag_name)"
$uploadUrlTemplate = $rel.upload_url
if (-not $uploadUrlTemplate) { throw "创建 release 失败: $resp" }

function Upload($path, $name) {
  if (-not (Test-Path $path)) { "MISS $path"; return }
  $len = (Get-Item $path).Length
  $u = $uploadUrlTemplate.Replace('{?name,label}', "?name=$name")
  $out = & curl.exe -sS -X POST -H "Authorization: Bearer $tok" -H "User-Agent: fuyao" -H "Content-Type: application/octet-stream" --data-binary "@$path" $u
  $a = $out | ConvertFrom-Json
  if ($a.browser_download_url) { "OK  $name  $len B  $($a.browser_download_url)" } else { "FAIL $name -> $out" }
}

Upload 'E:\AI\fuyao-build\app\out\FuyaoHotLocal.apk' 'FuyaoHotLocal.apk'
Upload 'E:\AI\DeepSeek\fuyao247\dist-exe\FuyaoHotSetup-v13715-shell.exe' 'FuyaoHotSetupCN.exe'