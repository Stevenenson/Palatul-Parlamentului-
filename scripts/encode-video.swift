// Re-encodes a movie to H.264 at a fixed size and bitrate, with AAC audio, for the web (fast start).
// Usage: swift scripts/encode-video.swift <in.mov> public/media/videos/<name>.mp4 720 1280 2500000
// (portrait 720×1280 at 2.5 Mbps, as for the teachers' interviews; macOS only, no ffmpeg needed).
import AVFoundation
let args = CommandLine.arguments
let src = URL(fileURLWithPath: args[1]); let dst = URL(fileURLWithPath: args[2])
let W = Int(args[3])!, H = Int(args[4])!, bitrate = Int(args[5])!
try? FileManager.default.removeItem(at: dst)
let asset = AVURLAsset(url: src)
let vTrack = asset.tracks(withMediaType: .video)[0]
let aTrack = asset.tracks(withMediaType: .audio).first
let reader = try! AVAssetReader(asset: asset)
// The reader applies the track's rotation through a video composition, so portrait stays portrait.
let comp = AVMutableVideoComposition(propertiesOf: asset)
comp.renderSize = CGSize(width: W, height: H)
let natural = vTrack.naturalSize.applying(vTrack.preferredTransform)
let sx = CGFloat(W) / abs(natural.width), sy = CGFloat(H) / abs(natural.height)
let instruction = AVMutableVideoCompositionInstruction()
instruction.timeRange = CMTimeRange(start: .zero, duration: asset.duration)
let layer = AVMutableVideoCompositionLayerInstruction(assetTrack: vTrack)
layer.setTransform(vTrack.preferredTransform.concatenating(CGAffineTransform(scaleX: sx, y: sy)), at: .zero)
instruction.layerInstructions = [layer]
comp.instructions = [instruction]
let vOut = AVAssetReaderVideoCompositionOutput(videoTracks: [vTrack], videoSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA])
vOut.videoComposition = comp
reader.add(vOut)
var aOut: AVAssetReaderTrackOutput? = nil
if let a = aTrack { aOut = AVAssetReaderTrackOutput(track: a, outputSettings: [AVFormatIDKey: kAudioFormatLinearPCM]); reader.add(aOut!) }
let writer = try! AVAssetWriter(outputURL: dst, fileType: .mp4)
writer.shouldOptimizeForNetworkUse = true
let vIn = AVAssetWriterInput(mediaType: .video, outputSettings: [
  AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: W, AVVideoHeightKey: H,
  AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: bitrate, AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel, AVVideoMaxKeyFrameIntervalKey: 60]])
vIn.expectsMediaDataInRealTime = false
writer.add(vIn)
var aIn: AVAssetWriterInput? = nil
if aOut != nil { aIn = AVAssetWriterInput(mediaType: .audio, outputSettings: [AVFormatIDKey: kAudioFormatMPEG4AAC, AVNumberOfChannelsKey: 2, AVSampleRateKey: 44100, AVEncoderBitRateKey: 128000]); writer.add(aIn!) }
reader.startReading(); writer.startWriting(); writer.startSession(atSourceTime: .zero)
let group = DispatchGroup()
func pump(_ input: AVAssetWriterInput, _ output: AVAssetReaderOutput, _ q: String) {
  group.enter()
  input.requestMediaDataWhenReady(on: DispatchQueue(label: q)) {
    while input.isReadyForMoreMediaData {
      if let b = output.copyNextSampleBuffer() { input.append(b) } else { input.markAsFinished(); group.leave(); return }
    }
  }
}
pump(vIn, vOut, "v"); if let i = aIn, let o = aOut { pump(i, o, "a") }
group.wait()
let done = DispatchSemaphore(value: 0)
writer.finishWriting { done.signal() }
done.wait()
print(writer.status == .completed ? "ok" : "failed: \(String(describing: writer.error))")
