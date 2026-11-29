# Suivi automatique des Songes Infinis pour l'overlay songes.html.
# Lit le bandeau du jeu a l'ecran (ex. "Palier V - Profondeur 26 / Paradoxe 1") avec la
# reconnaissance de texte de Windows, et le donne a l'overlay sur http://127.0.0.1:8765/.
# Il ne fait que regarder ton ecran : il ne touche ni au jeu ni a sa memoire.
# Le bandeau est retrouve tout seul sur l'ecran (plus besoin de le pointer a la souris).
# Laisse cette fenetre ouverte pendant le live. Ctrl+C pour arreter.

$ErrorActionPreference = 'Stop'
$VERSION = 7
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$cfg = Join-Path $here 'songes-zone.json'

Add-Type -AssemblyName System.Drawing, System.Windows.Forms, System.Runtime.WindowsRuntime
Add-Type -Namespace Native -Name Dpi -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();'
[Native.Dpi]::SetProcessDPIAware() | Out-Null
# Le bandeau est ecrit en blanc sur le decor du jeu : on ne garde que les pixels presque blancs
# (texte noir sur fond blanc), bien plus facile a lire pour la reconnaissance de texte.
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System; using System.Drawing; using System.Drawing.Imaging; using System.Runtime.InteropServices;
public static class SongesImg {
    public static void WhiteText(Bitmap b) {
        Rectangle r = new Rectangle(0, 0, b.Width, b.Height);
        BitmapData d = b.LockBits(r, ImageLockMode.ReadWrite, PixelFormat.Format32bppArgb);
        int n = Math.Abs(d.Stride) * b.Height; byte[] p = new byte[n];
        Marshal.Copy(d.Scan0, p, 0, n);
        for (int i = 0; i < n; i += 4) {
            int bl = p[i], g = p[i + 1], rd = p[i + 2];
            int mx = Math.Max(rd, Math.Max(g, bl)), mn = Math.Min(rd, Math.Min(g, bl));
            byte v = (mn >= 200 && mx - mn <= 40) ? (byte)0 : (byte)255;
            p[i] = v; p[i + 1] = v; p[i + 2] = v; p[i + 3] = 255;
        }
        Marshal.Copy(p, 0, d.Scan0, n); b.UnlockBits(d);
    }
}
'@
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.SoftwareBitmap, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Globalization.Language, Windows.Foundation, ContentType = WindowsRuntime]

$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Await($op, [Type]$type) {
    $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op)); $t.Wait(-1) | Out-Null; $t.Result
}

$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage([Windows.Globalization.Language]::new('fr-FR'))
if (-not $engine) { $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages() }
if (-not $engine) { Write-Host "La reconnaissance de texte de Windows n'est pas disponible." -ForegroundColor Red; exit 1 }
$maxDim = [int][Windows.Media.Ocr.OcrEngine]::MaxImageDimension

# Lit une zone de l'ecran. $k = agrandissement, $white = ne garder que le texte blanc. Renvoie le resultat complet.
function Ocr-Region([int]$x, [int]$y, [int]$w, [int]$h, [double]$k = 3, [bool]$white = $false) {
    $bmp = New-Object System.Drawing.Bitmap $w, $h, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.CopyFromScreen($x, $y, 0, 0, $bmp.Size); $g.Dispose()
    if ($white) { [SongesImg]::WhiteText($bmp) }
    $bw = [int]($w * $k); $bh = [int]($h * $k)
    $big = New-Object System.Drawing.Bitmap $bw, $bh
    $g2 = [System.Drawing.Graphics]::FromImage($big)
    $g2.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g2.DrawImage($bmp, 0, 0, $bw, $bh); $g2.Dispose(); $bmp.Dispose()
    $ms = New-Object System.IO.MemoryStream
    $big.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png); $big.Dispose()
    $ms.Position = 0
    $ras = [System.IO.WindowsRuntimeStreamExtensions]::AsRandomAccessStream($ms)
    $dec = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($ras)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $sb = Await ($dec.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $res = Await ($engine.RecognizeAsync($sb)) ([Windows.Media.Ocr.OcrResult])
    $ms.Dispose()
    return $res
}
function Text-Of($res) { ($res.Lines | ForEach-Object { $_.Text }) -join "`n" }

# Cherche le bandeau des Songes sur chaque ecran : la ligne qui contient "Profondeur".
function Find-Banner {
    foreach ($scr in [System.Windows.Forms.Screen]::AllScreens) {
        $b = $scr.Bounds
        $k = [Math]::Min(2.0, [Math]::Floor(($maxDim / [Math]::Max($b.Width, $b.Height)) * 10) / 10)
        if ($k -lt 1) { $k = 1 }
        foreach ($white in $true, $false) {
            try { $res = Ocr-Region $b.X $b.Y $b.Width $b.Height $k $white } catch { continue }
            foreach ($line in $res.Lines) {
                if ($line.Text -notmatch 'Pro\w*ndeur') { continue }
                $x0 = [double]::MaxValue; $y0 = [double]::MaxValue; $x1 = 0.0; $y1 = 0.0
                foreach ($wd in $line.Words) {
                    $r = $wd.BoundingRect
                    $x0 = [Math]::Min($x0, $r.X); $y0 = [Math]::Min($y0, $r.Y)
                    $x1 = [Math]::Max($x1, $r.X + $r.Width); $y1 = [Math]::Max($y1, $r.Y + $r.Height)
                }
                $lh = ($y1 - $y0) / $k; $lw = ($x1 - $x0) / $k
                # la ligne trouvee est celle du milieu : on prend aussi le nom du palier au-dessus et la difficulte en dessous
                return @{ x = [int]($b.X + $x0 / $k - 10); y = [int]($b.Y + $y0 / $k - $lh * 1.7)
                          w = [int]([Math]::Max($lw * 1.35, 260) + 20); h = [int]($lh * 4.6) }
            }
        }
    }
    return $null
}

# --- reglages memorises : zone du bandeau (trouvee toute seule) et zone du chat (optionnelle) ---
$zone = $null; $chatZone = $null
if (Test-Path $cfg) {
    try {
        $saved = Get-Content $cfg -Raw | ConvertFrom-Json
        if ($saved.PSObject.Properties['chat'] -and $saved.chat) { $chatZone = $saved.chat }
        if ($saved.PSObject.Properties['auto'] -and $saved.auto) { $zone = @{ x = $saved.x; y = $saved.y; w = $saved.w; h = $saved.h } }
    } catch { }
}
function Save-Config {
    $o = @{ auto = $true }
    if ($zone) { $o.x = $zone.x; $o.y = $zone.y; $o.w = $zone.w; $o.h = $zone.h }
    if ($chatZone) { $o.chat = @{ x = $chatZone.x; y = $chatZone.y; w = $chatZone.w; h = $chatZone.h } }
    $o | ConvertTo-Json -Depth 4 | Set-Content $cfg -Encoding UTF8
}
$silent = $args -contains '-silent'      # demarrage automatique : aucune question, fenetre cachee
if (-not $silent -and ($args -contains '-chat' -or (-not $chatZone -and -not (Test-Path $cfg)))) {
    Write-Host "Zone du CHAT (pour reperer les legendes droppees). Tape n puis Entree pour passer." -ForegroundColor Cyan
    $r = Read-Host "1) Souris sur le coin HAUT-GAUCHE de la zone de texte du chat, puis Entree ici (ou n)"
    if ($r -ne 'n') {
        $a = [System.Windows.Forms.Cursor]::Position
        Read-Host "2) Souris sur le coin BAS-DROIT de la zone de texte du chat, puis Entree" | Out-Null
        $b = [System.Windows.Forms.Cursor]::Position
        $c = @{ x = [Math]::Min($a.X, $b.X); y = [Math]::Min($a.Y, $b.Y); w = [Math]::Abs($b.X - $a.X); h = [Math]::Abs($b.Y - $a.Y) }
        if ($c.w -ge 60 -and $c.h -ge 20) { $chatZone = $c; Write-Host "Zone du chat enregistree." -ForegroundColor Green }
        else { Write-Host "Zone du chat trop petite : ignoree." }
    }
    Save-Config
}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add('http://127.0.0.1:8765/')
$listener.Prefixes.Add('http://localhost:8765/')
try { $listener.Start() } catch { if ($silent) { exit 0 }; Write-Host "Le port 8765 est deja pris : un autre suivi tourne deja. Ferme-le d'abord." -ForegroundColor Red; exit 1 }
Write-Host ""
Write-Host "Suivi des Songes (version $VERSION) en cours. Laisse cette fenetre ouverte. (Ctrl+C pour arreter)" -ForegroundColor Green
Write-Host "Le bandeau des Songes est cherche tout seul a l'ecran. Pour (re)pointer le chat : relance avec -chat."
Write-Host "Adresse de l'overlay pour OBS :  http://127.0.0.1:8765/songes.html" -ForegroundColor Cyan

$state = @{ depth = 0; diff = ''; level = 0; stamp = 0; chat = ''; chatOn = [bool]$chatZone; text = ''; version = $VERSION; banner = [bool]$zone }
$pending = $listener.GetContextAsync()
$lastRead = [DateTime]::MinValue; $lastSearch = [DateTime]::MinValue
$candidate = $null; $seen = 0; $misses = 0
# Quand Dofus n'est pas ouvert, on ne lit pas l'ecran du tout (le programme ne consomme alors presque rien).
$gameOn = $false; $lastGameCheck = [DateTime]::MinValue
function Test-Game {
    foreach ($p in Get-Process -ErrorAction SilentlyContinue) {
        if ($p.ProcessName -like 'Dofus*' -or $p.MainWindowTitle -like '*Dofus*') { return $true }
    }
    return $false
}
$fix = { param($t) (($t -replace '[Il|!]', '1') -replace '[Oo]', '0' -replace '[Ss]', '5' -replace '[Gb]', '6' -replace '[Zz]', '2' -replace 'B', '8') }

try {
    while ($true) {
        if ($pending.IsCompleted) {
            $ctx = $pending.Result
            $ctx.Response.Headers.Add('Access-Control-Allow-Origin', '*')
            $ctx.Response.Headers.Add('Access-Control-Allow-Private-Network', 'true')
            $ctx.Response.Headers.Add('Access-Control-Allow-Headers', '*')
            try {
                # OBS refuse qu'une page en fichier local interroge ce programme : c'est donc lui qui sert
                # l'overlay (http://127.0.0.1:8765/songes.html) et ses images, en plus des donnees lues.
                $name = [IO.Path]::GetFileName([Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath))
                $ext = [IO.Path]::GetExtension($name).ToLower()
                $types = @{ '.html' = 'text/html; charset=utf-8'; '.png' = 'image/png'; '.jpg' = 'image/jpeg'; '.jpeg' = 'image/jpeg'; '.webp' = 'image/webp'; '.gif' = 'image/gif' }
                $file = if ($name) { Join-Path $here $name } else { $null }
                if ($name -and $types.ContainsKey($ext) -and (Test-Path -LiteralPath $file)) {
                    $bytes = [IO.File]::ReadAllBytes($file)
                    $ctx.Response.ContentType = $types[$ext]
                    $ctx.Response.Headers.Add('Cache-Control', 'no-cache')
                } elseif (-not $name -or $name -eq 'state') {
                    $bytes = [Text.Encoding]::UTF8.GetBytes(($state | ConvertTo-Json -Compress))
                    $ctx.Response.ContentType = 'application/json; charset=utf-8'
                } else {
                    $bytes = [Text.Encoding]::UTF8.GetBytes('introuvable'); $ctx.Response.StatusCode = 404
                }
                $ctx.Response.ContentLength64 = $bytes.Length
                $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
                $ctx.Response.Close()
            } catch { try { $ctx.Response.Abort() } catch { } }
            $pending = $listener.GetContextAsync()
        }
        if (([DateTime]::Now - $lastGameCheck).TotalSeconds -ge 6) { $lastGameCheck = [DateTime]::Now; $gameOn = Test-Game }
        if ($gameOn -and ([DateTime]::Now - $lastRead).TotalMilliseconds -ge 1000) {
            $lastRead = [DateTime]::Now
            $text = ''
            if ($zone) {
                try { $text = Text-Of (Ocr-Region $zone.x $zone.y $zone.w $zone.h 3 $true) } catch { $text = '' }
                if ($text -notmatch 'ndeur') { try { $text = Text-Of (Ocr-Region $zone.x $zone.y $zone.w $zone.h 3 $false) } catch { } }
            }
            if ($text -match 'ndeur') { $misses = 0 } else { $misses++ }
            # bandeau pas (ou plus) trouve a cet endroit : on le recherche sur tout l'ecran, au plus toutes les 4 s
            if ((-not $zone -or $misses -ge 3) -and ([DateTime]::Now - $lastSearch).TotalSeconds -ge 4) {
                $lastSearch = [DateTime]::Now
                $found = Find-Banner
                if ($found) {
                    $zone = $found; $misses = 0; $state.banner = $true; Save-Config
                    Write-Host "$(Get-Date -Format HH:mm:ss)  Bandeau trouve en ($($zone.x), $($zone.y))" -ForegroundColor Cyan
                } elseif ($state.banner -or $state.stamp -eq 0) {
                    if ($state.banner) { Write-Host "$(Get-Date -Format HH:mm:ss)  Bandeau introuvable a l'ecran (jeu masque ou hors Songes ?). Je continue a chercher." -ForegroundColor DarkYellow }
                    $state.banner = $false
                }
            }
            if ($chatZone) { try { $state.chat = Text-Of (Ocr-Region $chatZone.x $chatZone.y $chatZone.w $chatZone.h 2 $false) } catch { } }
            $state.text = $text
            $depth = 0; $diff = ''; $level = 0
            if ($text -match 'Pro\w*ndeur\s*[:.]?\s*([0-9IlOoSsGbZzB|!]{1,2})(?![0-9A-Za-z])') { $depth = [int](& $fix $Matches[1]) }
            if ($text -match '(R.ve|Parad\w*|Cauch\w*)\s*([0-9Il|!])') {
                $w = $Matches[1]; $level = [int](& $fix $Matches[2])
                if ($w -like 'R*') { $diff = "R$([char]0xEA)ve" } elseif ($w -like 'P*') { $diff = 'Paradoxe' } else { $diff = 'Cauchemar' }
            }
            # controle avec le palier (I a V) : une profondeur qui ne colle pas au palier est une erreur de lecture
            if ($depth -gt 0 -and $text -match 'Pa[l1I]ier\s*([IVX1l|]{1,3})(?![A-Za-z])') {
                $pal = @{ 'I' = 1; 'II' = 2; 'III' = 3; 'IV' = 4; 'V' = 5 }[(($Matches[1] -replace '[1l|]', 'I'))]
                if ($pal) {
                    $lo = @(0, 1, 4, 10, 16, 22)[[int]$pal]; $hi = @(0, 3, 9, 15, 21, 26)[[int]$pal]
                    if ($depth -lt $lo -or $depth -gt $hi) { $depth = 0 }
                }
            }
            if ($depth -ge 1 -and $depth -le 26) {
                # on attend 2 lectures identiques de suite pour eviter les erreurs de lecture
                $key = "$depth|$diff|$level"
                if ($key -eq $candidate) { $seen++ } else { $candidate = $key; $seen = 1 }
                if ($seen -eq 2 -and ($depth -ne $state.depth -or ($diff -and ($diff -ne $state.diff -or $level -ne $state.level)))) {
                    if ($state.depth -gt 0 -and $depth -lt $state.depth) { Write-Host "$(Get-Date -Format HH:mm:ss)  Nouvelle run" -ForegroundColor Yellow }
                    $state.depth = $depth; if ($diff) { $state.diff = $diff; $state.level = $level }
                    $state.stamp = [int64]([DateTime]::UtcNow - [DateTime]'1970-01-01').TotalMilliseconds
                    Write-Host "$(Get-Date -Format HH:mm:ss)  Profondeur $depth  $($state.diff) $($state.level)"
                }
            }
        }
        Start-Sleep -Milliseconds 80
    }
} finally { $listener.Stop() }
