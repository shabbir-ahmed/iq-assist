import AppKit

// Render the same SVG used by the sidebar, preserving transparent outer margins.
guard CommandLine.arguments.count == 4,
      let image = NSImage(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1])) else {
    fputs("Usage: render-icon source.svg output.iconset preview.png\n", stderr)
    exit(1)
}
let iconset = URL(fileURLWithPath: CommandLine.arguments[2], isDirectory: true)
try FileManager.default.createDirectory(at: iconset, withIntermediateDirectories: true)

func render(_ pixels: Int) throws -> Data {
    guard let bitmap = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: pixels, pixelsHigh: pixels,
        bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
        colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0),
        let context = NSGraphicsContext(bitmapImageRep: bitmap) else {
        throw NSError(domain: "AppIcon", code: 1)
    }
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = context
    context.imageInterpolation = .high
    context.cgContext.clear(CGRect(x: 0, y: 0, width: pixels, height: pixels))
    image.draw(in: NSRect(x: 0, y: 0, width: pixels, height: pixels),
        from: .zero, operation: .sourceOver, fraction: 1)
    NSGraphicsContext.restoreGraphicsState()
    guard let png = bitmap.representation(using: .png, properties: [:]) else {
        throw NSError(domain: "AppIcon", code: 2)
    }
    return png
}

var images: [Int: Data] = [:]
for pixels in [1024, 512, 256, 128, 64, 32, 16] { images[pixels] = try render(pixels) }
for points in [16, 32, 128, 256, 512] {
    try images[points]!.write(to: iconset.appendingPathComponent("icon_\(points)x\(points).png"), options: .atomic)
    try images[points * 2]!.write(to: iconset.appendingPathComponent("icon_\(points)x\(points)@2x.png"), options: .atomic)
}
try images[1024]!.write(to: URL(fileURLWithPath: CommandLine.arguments[3]), options: .atomic)
