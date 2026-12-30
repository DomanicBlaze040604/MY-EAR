// Package the existing MY-EAR master for the sizes defined by Xcode.
import AppKit
import Foundation

struct Catalog: Decodable {
    struct Image: Decodable {
        let filename: String
        let size: String
        let scale: String
    }
    let images: [Image]
}

let directory = URL(fileURLWithPath: "ios/Runner/Assets.xcassets/AppIcon.appiconset", isDirectory: true)
let manifest = try Data(contentsOf: directory.appendingPathComponent("Contents.json"))
let catalog = try JSONDecoder().decode(Catalog.self, from: manifest)
guard let source = NSImage(contentsOfFile: "assets/my-ear.png")?.cgImage(forProposedRect: nil, context: nil, hints: nil) else {
    fatalError("Missing MY-EAR master")
}
for image in catalog.images {
    let points = Double(image.size.components(separatedBy: "x")[0])!
    let pixels = Int(points * Double(image.scale.dropLast())!)
    let context = CGContext(data: nil, width: pixels, height: pixels, bitsPerComponent: 8,
                            bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(),
                            bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
    let bounds = CGRect(x: 0, y: 0, width: pixels, height: pixels)
    context.setFillColor(CGColor(gray: 1, alpha: 1))
    context.fill(bounds)
    context.interpolationQuality = .high
    context.draw(source, in: bounds)
    let bitmap = NSBitmapImageRep(cgImage: context.makeImage()!)
    guard let png = bitmap.representation(using: .png, properties: [:]) else {
        fatalError("Could not package app icon")
    }
    try png.write(to: directory.appendingPathComponent(image.filename), options: .atomic)
}
