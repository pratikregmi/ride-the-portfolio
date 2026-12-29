import Foundation
import Vision
import CoreImage
import ImageIO
import UniformTypeIdentifiers

// Usage: swift segment.swift input.jpg outdir
let args = CommandLine.arguments
let input = URL(fileURLWithPath: args[1])
let outDir = URL(fileURLWithPath: args[2])
guard let src = CGImageSourceCreateWithURL(input as CFURL, nil), let cg = CGImageSourceCreateImageAtIndex(src, 0, nil) else { fatalError("cannot read image") }
let ctx = CIContext()
let w = cg.width, h = cg.height

func save(_ image: CIImage, _ name: String) {
  let url = outDir.appendingPathComponent(name)
  let rect = CGRect(x: 0, y: 0, width: w, height: h)
  guard let out = ctx.createCGImage(image, from: rect) else { print("render failed", name); return }
  let dest = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil)!
  CGImageDestinationAddImage(dest, out, nil)
  CGImageDestinationFinalize(dest)
  print("wrote", name)
}

func scaled(_ buf: CVPixelBuffer) -> CIImage {
  let m = CIImage(cvPixelBuffer: buf)
  return m.transformed(by: CGAffineTransform(scaleX: CGFloat(w) / m.extent.width, y: CGFloat(h) / m.extent.height))
}

// 1. Person segmentation (soft matte, good for hair).
let person = VNGeneratePersonSegmentationRequest()
person.qualityLevel = .accurate
person.outputPixelFormat = kCVPixelFormatType_OneComponent8
let handler = VNImageRequestHandler(cgImage: cg, options: [:])
try handler.perform([person])
if let r = person.results?.first {
  save(scaled(r.pixelBuffer), "mask-person.png")
}

// 2. Foreground instance mask (subject lifting), if available.
if #available(macOS 14.0, *) {
  let fg = VNGenerateForegroundInstanceMaskRequest()
  try handler.perform([fg])
  if let r = fg.results?.first {
    let buf = try r.generateScaledMaskForImage(forInstances: r.allInstances, from: handler)
    save(CIImage(cvPixelBuffer: buf), "mask-subject.png")
    print("instances", r.allInstances.count)
  }
}
