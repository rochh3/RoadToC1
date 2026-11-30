# RoadToC1 — permite que el móvil (misma red de casa) entre al puerto 5180 de WSL.
# Ejecutar como administrador. Solo acepta conexiones de la red local, no de internet.
$port = 5180
$lan = @("192.168.0.0/16", "10.0.0.0/8", "172.16.0.0/12")
$wsl = "{40E0AC32-46A5-438A-A0B2-2B479E8F2E90}"

Remove-NetFirewallHyperVRule -Name "RoadToC1-Phone" -ErrorAction SilentlyContinue
New-NetFirewallHyperVRule -Name "RoadToC1-Phone" -DisplayName "RoadToC1 phone (LAN)" -Direction Inbound `
  -VMCreatorId $wsl -Protocol TCP -LocalPorts $port -RemoteAddresses $lan -Action Allow | Out-Null

Remove-NetFirewallRule -Name "RoadToC1-Phone" -ErrorAction SilentlyContinue
New-NetFirewallRule -Name "RoadToC1-Phone" -DisplayName "RoadToC1 phone (LAN)" -Direction Inbound `
  -Protocol TCP -LocalPort $port -RemoteAddress $lan -Profile Any -Action Allow | Out-Null

Write-Host "Listo: puerto $port abierto solo para la red local."
