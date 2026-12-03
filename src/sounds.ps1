# Persistent local audio worker: no PowerShell startup per signal.
$ErrorActionPreference='Stop'
$players=@{}
foreach($kind in @('captured','success','partial','error','duplicate','started','finished')){
  $path=Join-Path $PSScriptRoot "../public/sounds/$kind.wav"
  $p=New-Object System.Media.SoundPlayer $path
  $p.Load();$players[$kind]=$p
}
[Console]::WriteLine('READY')
while($null -ne ($kind=[Console]::ReadLine())){
  try {if($players.ContainsKey($kind)){$players[$kind].Play()}}
  catch {} finally {[Console]::WriteLine('DONE')}
}
