# Render the selected two-line wordmark on opaque black so the platform owns corner masking.
Add-Type -AssemblyName System.Drawing
$iconDirectory = Join-Path $PSScriptRoot '../public/icons'
$artPath = Join-Path $PSScriptRoot '../docs/product/assets/branding/overload-electric-blue-stacked.png'
$wordmark = [System.Drawing.Bitmap]::new((Resolve-Path -LiteralPath $artPath).Path)
try {
    foreach ($item in @(
        @{ Name = 'icon-192.png'; Size = 192; WidthRatio = .76 }
        @{ Name = 'icon-512.png'; Size = 512; WidthRatio = .76 }
        @{ Name = 'maskable-512.png'; Size = 512; WidthRatio = .69 }
        @{ Name = 'apple-touch-icon.png'; Size = 180; WidthRatio = .76 }
    )) {
        $size = $item.Size
        $width = [int][Math]::Round($size * $item.WidthRatio)
        $height = [int][Math]::Round($width * $wordmark.Height / $wordmark.Width)
        $area = [System.Drawing.Rectangle]::new([int](($size - $width) / 2), [int](($size - $height) / 2), $width, $height)
        $bitmap = [System.Drawing.Bitmap]::new($size, $size)
        $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
        try {
            $graphics.Clear([System.Drawing.Color]::Black)
            $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
            $graphics.DrawImage($wordmark, $area)
            $bitmap.Save((Join-Path $iconDirectory $item.Name), [System.Drawing.Imaging.ImageFormat]::Png)
        } finally {
            $graphics.Dispose()
            $bitmap.Dispose()
        }
    }
} finally {
    $wordmark.Dispose()
}
