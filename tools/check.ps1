# Controlli prima di un rilascio. Si avvia dalle attività di VS Code (Ctrl+Shift+B).
Set-Location (Split-Path $PSScriptRoot -Parent)
$errors = 0
function Ok($m)   { Write-Host "OK       $m" -ForegroundColor Green }
function Warn($m) { Write-Host "AVVISO   $m" -ForegroundColor Yellow }
function Bad($m)  { Write-Host "ERRORE   $m" -ForegroundColor Red; $script:errors++ }

Write-Host "=== File e maiuscole/minuscole (come sul server di Itch.io) ===" -ForegroundColor Cyan
$rootNames = (Get-ChildItem -File).Name
foreach ($f in "index.html","style.css","game.js","progress.js","options.js","welcome.js","sw.js","manifest.json","main.js","package.json","package-lock.json","LICENSE","README.md","CREDITS.txt") {
  if ($rootNames -ccontains $f) { Ok $f } else { Bad "manca (o maiuscole diverse): $f" }
}
# [v1.9.4] ogni script caricato da index.html (moduli in src/ compresi) deve esistere con le stesse maiuscole
$scripts = [regex]::Matches((Get-Content index.html -Raw), '<script src="([^"?]+)') | ForEach-Object { $_.Groups[1].Value }
foreach ($f in $scripts) {
  $cur = "."
  $found = $true
  foreach ($part in $f -split "/") {
    $names = if (Test-Path $cur -PathType Container) { (Get-ChildItem $cur -Force).Name } else { @() }
    if ($names -ccontains $part) { $cur = Join-Path $cur $part } else { $found = $false; break }
  }
  if (-not $found) { Bad "manca (o maiuscole diverse): $f" } elseif ($f -like "*/*") { Ok $f }
}
if ((Get-ChildItem -Directory).Name -ccontains "Assets") { Ok "cartella Assets" } else { Bad "cartella Assets non trovata (attenzione alla A maiuscola)" }
$assetNames = if ((Get-ChildItem -Directory).Name -ccontains "Assets") { (Get-ChildItem Assets -File).Name } else { @() }
foreach ($f in "player.png","player_green.png","player_pink.png","player_neon.png","player_rainbow.png","player_void_eclipse.png","player_king.png","coin.png","bat.png","boss_king.png","boss_sentinel.png","bat_darter.png","music_menu.mp3","music_game.mp3","music_game2.mp3","music_boss1.mp3","music_boss2.mp3","icon-192.png","icon-512.png","icon-maskable-512.png","exo2.woff2") {
  if ($assetNames -ccontains $f) { Ok "Assets/$f" } else { Bad "manca Assets/$f" }
}

Write-Host "=== Marcatori di conflitto ===" -ForegroundColor Cyan
$hits = Get-ChildItem -Recurse -File -Include *.html,*.js,*.css,*.md,*.txt,*.yml,LICENSE |
  Where-Object { $_.FullName -notmatch '\\(node_modules|\.git|dist|Itch-build|build)\\' } |
  Select-String -Pattern '^(<<<<<<<|=======|>>>>>>>)'
if ($hits) { $hits | ForEach-Object { Bad "marcatore di conflitto in $($_.Path):$($_.LineNumber)" } }
else { Ok "nessun marcatore di conflitto" }

Write-Host "=== Versione ===" -ForegroundColor Cyan
$html = Get-Content index.html -Raw
$v = $null
if ($html -match 'class="version">v(\d+\.\d+\.\d+)') { $v = $Matches[1]; Ok "versione in index.html: v$v" }
else { Bad "etichetta della versione non trovata in index.html" }
if ($v) {
  if ((Get-Content README.md -Raw) -match ("### v" + [regex]::Escape($v))) { Ok "README ha la sezione v$v" } else { Bad "README senza la sezione v$v" }
  if (Test-Path "release-notes/v$v.md") { Ok "release-notes/v$v.md" } else { Bad "manca release-notes/v$v.md" }
  $q = [regex]::Matches($html, '\?v=(\d+\.\d+\.\d+)') | ForEach-Object { $_.Groups[1].Value } | Sort-Object -Unique
  if (@($q).Count -eq 0 -or (@($q).Count -eq 1 -and $q -eq $v)) { Ok "parametri ?v= coerenti" } else { Bad "parametri ?v= non coerenti: $($q -join ', ')" }
  $sw = Get-Content sw.js -Raw
  if ($sw -match 'const VERSION = "(\d+\.\d+\.\d+)"') {
    if ($Matches[1] -eq $v) { Ok "sw.js: versione coerente" } else { Bad "sw.js ha la versione $($Matches[1]) invece di $v" }
  } else { Bad "VERSION non trovata in sw.js" }
}

Write-Host "=== Codice ===" -ForegroundColor Cyan
if (Select-String -Path $scripts -Pattern 'console\.log|debugger' -Quiet) { Warn "un file del gioco contiene console.log o debugger" } else { Ok "nessun console.log o debugger" }
# [audit] il controllo del manifest non dipende da Node: ora gira sempre
try { Get-Content manifest.json -Raw | ConvertFrom-Json | Out-Null; Ok "manifest.json valido" } catch { Bad "manifest.json non è un JSON valido" }
if (Get-Command node -ErrorAction SilentlyContinue) {
  # [v1.9.4] tutti gli script di index.html, moduli in src/ compresi
  foreach ($f in $scripts) {
    node --check $f
    if ($LASTEXITCODE -eq 0) { Ok "${f}: sintassi valida" } else { Bad "${f}: errore di sintassi" }
  }
  node --check main.js
  if ($LASTEXITCODE -eq 0) { Ok "main.js: sintassi valida" } else { Bad "main.js: errore di sintassi" }
  # [audit] test automatici del gioco (tests/run.js)
  if (Test-Path tests/run.js) {
    node tests/run.js --quiet
    if ($LASTEXITCODE -eq 0) { Ok "test automatici superati" } else { Bad "test automatici falliti (avvia: npm test)" }
  }
  # [v1.8.0] bot di bilanciamento: il report completo va fatto prima di ogni rilascio (npm run balance)
  if (Test-Path tools/balance/run.js) {
    node tools/balance/run.js --check
    if ($LASTEXITCODE -eq 0) { Ok "report di bilanciamento valido, nessun blocco (gli avvisi sono nel report)" }
    elseif ($LASTEXITCODE -eq 1) { Bad "il bot di bilanciamento ha trovato un BLOCCO (vedi balance-reports/v$v.md)" }
    else { Bad "report di bilanciamento mancante o vecchio (avvia: npm run balance)" }
  }
} else { Warn "Node.js non installato: salto il controllo di sintassi e i test" }

Write-Host "=== Git ===" -ForegroundColor Cyan
# [audit] si controlla il codice di uscita di git: se git fallisce non si dice "OK"
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  Bad "git non trovato: impossibile controllare il repository"
} else {
  $status = git status --porcelain 2>&1
  if ($LASTEXITCODE -ne 0) { Bad "git status non riuscito: $status" }
  elseif ($status) { Warn "ci sono modifiche non salvate in Git" }
  else { Ok "nessuna modifica in sospeso" }
  if ($v) {
    $tag = git tag -l "v$v" 2>&1
    if ($LASTEXITCODE -ne 0) { Bad "git tag non riuscito: $tag" }
    elseif ($tag) { Warn "il tag v$v esiste già" }
    else { Ok "il tag v$v non esiste ancora (pronto per il rilascio)" }
  }
}

Write-Host ""
if ($errors -eq 0) { Write-Host "Tutto a posto." -ForegroundColor Green }
else { Write-Host "$errors problema/i da correggere prima del rilascio." -ForegroundColor Red; exit 1 }
