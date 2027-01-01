import AudioToolbox
import AVFoundation
import ExpoModulesCore
import UserNotifications

/// Alerts that work with the screen locked and the silent switch on, without the paid
/// push-notification entitlement that a free Apple account doesn't have.
public final class PillarOfFireDeviceModule: Module {
  private let voice = Voice()

  public func definition() -> ModuleDefinition {
    Name("PillarOfFireDevice")

    AsyncFunction("requestAlerts") { (promise: Promise) in
      UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { granted, _ in
        promise.resolve(granted)
      }
    }

    AsyncFunction("alert") { (title: String, body: String, language: String) in
      let content = UNMutableNotificationContent()
      content.title = title
      content.body = body
      content.sound = .default
      UNUserNotificationCenter.current().add(
        UNNotificationRequest(identifier: UUID().uuidString, content: content, trigger: nil))
      AudioServicesPlaySystemSound(kSystemSoundID_Vibrate)
      self.voice.say(title + ". " + body, language: language)
    }.runOnQueue(.main)

    /// A local notification at a later time. Asking again with the same id replaces it.
    AsyncFunction("remind") { (id: String, title: String, body: String, atMs: Double) in
      let seconds = atMs / 1000 - Date().timeIntervalSince1970
      guard seconds > 0 else { return }
      let content = UNMutableNotificationContent()
      content.title = title
      content.body = body
      content.sound = .default
      let trigger = UNTimeIntervalNotificationTrigger(timeInterval: seconds, repeats: false)
      UNUserNotificationCenter.current().add(
        UNNotificationRequest(identifier: id, content: content, trigger: trigger))
    }

    /// When a free Apple account's install stops opening. Nil for App Store installs.
    Function("installExpiry") { () -> Double? in
      guard let url = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision"),
            let data = try? Data(contentsOf: url),
            let start = data.range(of: Data("<?xml".utf8)),
            let end = data.range(of: Data("</plist>".utf8)),
            start.lowerBound < end.upperBound,
            let plist = try? PropertyListSerialization.propertyList(
              from: data.subdata(in: start.lowerBound..<end.upperBound), format: nil) as? [String: Any],
            let date = plist["ExpirationDate"] as? Date
      else { return nil }
      return date.timeIntervalSince1970 * 1000
    }

    /// Keeps the large map files out of iCloud backups.
    Function("skipBackup") { (uri: URL) in
      var url = uri
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      try url.setResourceValues(values)
    }
  }
}

/// Speaks over music and the silent switch, then lets the music return to full volume.
private final class Voice: NSObject, AVSpeechSynthesizerDelegate {
  private let synthesizer = AVSpeechSynthesizer()

  override init() {
    super.init()
    synthesizer.delegate = self
  }

  func say(_ text: String, language: String) {
    let session = AVAudioSession.sharedInstance()
    try? session.setCategory(.playback, mode: .voicePrompt, options: [.duckOthers])
    try? session.setActive(true)
    let utterance = AVSpeechUtterance(string: text)
    utterance.voice = AVSpeechSynthesisVoice(language: language)
    synthesizer.stopSpeaking(at: .immediate)
    synthesizer.speak(utterance)
  }

  func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
    try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
  }
}
