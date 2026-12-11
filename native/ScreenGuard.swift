// This helper never returns recognized text or window titles to Inky.
import AppKit
import Vision

func sensitive(_ text: String) -> Bool {
    let pattern = #"(?i)password|passcode|one[- ]time (code|password)|verification code|private (key|browsing)|incognito|credit card|card number|bank account|direct messages?|recovery phrase|secret[_ -]?key|api[_ -]?key|bearer\s+[a-z0-9._-]{12,}|sk-[a-z0-9_-]{12,}|비밀\s*번호|인증\s*(번호|코드)|계좌\s*번호|카드\s*번호|개인\s*메시지|시크릿\s*모드|(?:\d[ -]?){13,19}\b|\b\d{6}[- ]?[1-4]\d{6}\b"#
    return text.range(of: pattern, options: .regularExpression) != nil
}

func target() throws {
    guard let front = NSWorkspace.shared.frontmostApplication,
          let name = front.localizedName, let bundle = front.bundleIdentifier,
          let windows = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]],
          let window = windows.first(where: {
              ($0[kCGWindowLayer as String] as? Int) == 0 &&
              ($0[kCGWindowOwnerPID as String] as? Int32) == front.processIdentifier
          }), let id = window[kCGWindowNumber as String] as? Int,
          let title = window[kCGWindowName as String] as? String, !sensitive(title)
    else { exit(2) }
    let data = try JSONSerialization.data(withJSONObject: ["id": id, "app": name, "bundle": bundle])
    FileHandle.standardOutput.write(data)
}

func inspect(_ file: String) throws {
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.recognitionLanguages = ["ko-KR", "en-US"]
    try VNImageRequestHandler(url: URL(fileURLWithPath: file)).perform([request])
    guard let lines = request.results else { exit(2) }
    let text = lines.compactMap { $0.topCandidates(1).first?.string }.joined(separator: "\n")
    if sensitive(text) { exit(3) }
}

do {
    switch Array(CommandLine.arguments.dropFirst()) {
    case ["target"]: try target()
    case let args where args.count == 2 && args[0] == "inspect": try inspect(args[1])
    default: exit(2)
    }
} catch { exit(2) }
