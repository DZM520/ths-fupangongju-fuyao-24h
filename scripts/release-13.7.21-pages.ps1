# 13.7.21 下载页：版本号 + APK SHA + version.js 覆盖（iOS 已于上一轮下线，不再处理）
$ErrorActionPreference = 'Stop'
$Owner = 'DZM520'; $Repo = 'ths-fupangongju-fuyao-24h'
$api = "https://api.github.com/repos/$Owner/$Repo"
$NEW = '13.7.21'
$APK_SHA = 'd8c2e20f3c94d2404127a1f5a5cb737bbf7625540e3e74eec907aea30daa9ad3'
$ROOT = 'E:\AI\DeepSeek\fuyao247'

$sig = @'
using System;
using System.Runtime.InteropServices;
public static class CredPg20 {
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
if (-not ('CredPg20' -as [type])) { Add-Type -TypeDefinition $sig -Language CSharp }
$tok = [CredPg20]::Get('git:https://github.com')
if (-not $tok) { throw '读取凭据失败' }
$h = @{ Authorization = "token $tok"; 'User-Agent' = 'fuyao-pg20'; Accept = 'application/vnd.github+json' }
$utf8 = New-Object System.Text.UTF8Encoding($false)

function JPost($url, $obj, $ua) {
  $json = $obj | ConvertTo-Json -Depth 12 -Compress
  $tmp = Join-Path $env:TEMP ('pg20-' + [guid]::NewGuid().ToString('N') + '.json')
  [IO.File]::WriteAllText($tmp, $json, $utf8)
  (& curl.exe -sS -X POST -H "Authorization: Bearer $tok" -H "User-Agent: $ua" -H 'Accept: application/vnd.github+json' -H 'Content-Type: application/json' --data-binary "@$tmp" $url) | ConvertFrom-Json
}

# 下载页正文
$raw = Invoke-RestMethod -Uri "$api/contents/docs/download/index.html?ref=main" -Headers $h -TimeoutSec 40
$t = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String(($raw.content -replace "`n", '')))
$t = $t.Replace('v13.7.20', 'v' + $NEW).Replace('13.7.20', $NEW)
$t = $t.Replace('9d931417fbe728512603e05e16d2e6b36d65259c983cd323628f4dd43d8e12c1', $APK_SHA)
$t = $t.Replace('2026-12-14', '2026-12-15').Replace('2026-12-13', '2026-12-15')
'--- 下载页自检 ---'
"  含 v13.7.21: " + $t.Contains('v' + $NEW)
"  含新 sha: " + $t.Contains($APK_SHA)
"  仍无 iosCard: " + (-not $t.Contains('iosCard'))
"  长度: $($raw.size) -> $($t.Length)"

# version.js 整份
$vjs = [IO.File]::ReadAllText("$ROOT\public\version.js", [Text.Encoding]::UTF8)

$b1 = JPost "$api/git/blobs" @{ content = [Convert]::ToBase64String($utf8.GetBytes($t)); encoding = 'base64' } 'fuyao-pb20a'
$b2 = JPost "$api/git/blobs" @{ content = [Convert]::ToBase64String($utf8.GetBytes($vjs)); encoding = 'base64' } 'fuyao-pb20b'
"blob index=$($b1.sha.Substring(0,7)) version=$($b2.sha.Substring(0,7))"

$done = $false
for ($try = 1; $try -le 3; $try++) {
  try {
    $t0 = Invoke-RestMethod -Uri "$api/git/trees/main?recursive=1" -Headers $h -TimeoutSec 60
    $entries = @(
      @{ path = 'docs/download/index.html'; mode = '100644'; type = 'blob'; sha = $b1.sha },
      @{ path = 'docs/download/version.js'; mode = '100644'; type = 'blob'; sha = $b2.sha }
    )
    $nt = JPost "$api/git/trees" @{ base_tree = $t0.sha; tree = $entries } 'fuyao-pt20'
    $parent = (Invoke-RestMethod -Uri "$api/git/ref/heads/main" -Headers $h -TimeoutSec 40).object.sha
    $cm = JPost "$api/git/commits" @{ message = "chore(download): 版本号与 APK SHA 同步 $NEW"; tree = $nt.sha; parents = @($parent) } 'fuyao-pc20'
    $body = @{ sha = $cm.sha; force = $false } | ConvertTo-Json -Compress
    $tmp = Join-Path $env:TEMP 'pg20-ref.json'
    [IO.File]::WriteAllText($tmp, $body, $utf8)
    $ref = & curl.exe -sS -X PATCH -H "Authorization: Bearer $tok" -H 'User-Agent: fuyao-pr20' -H 'Accept: application/vnd.github+json' -H 'Content-Type: application/json' --data-binary "@$tmp" "$api/git/refs/heads/main" | ConvertFrom-Json
    if ($ref.object.sha) { "ref 已更新 -> $($ref.object.sha.Substring(0,7))  (第 $try 次)"; $done = $true; break }
    else { "第 $try 次 ref 失败: $($ref.message)"; Start-Sleep -Seconds 2 }
  } catch { "第 $try 次异常: $($_.Exception.Message)"; Start-Sleep -Seconds 2 }
}
if (-not $done) { throw '下载页三次都没推上去' }

