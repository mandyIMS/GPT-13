import AVFoundation
import Foundation
import GeckoView

enum GPTSitePermissionStore {
    private static let defaultsKey = "GPTSitePermissions"

    static func decision(
        for permission: ContentPermission.Permission,
        host: String
    ) -> Bool? {
        let values = UserDefaults.standard.dictionary(forKey: defaultsKey) as? [String: Bool]
        return values?[key(for: permission, host: host)]
    }

    static func setDecision(
        _ allowed: Bool,
        for permission: ContentPermission.Permission,
        host: String
    ) {
        var values = UserDefaults.standard.dictionary(forKey: defaultsKey) as? [String: Bool] ?? [:]
        values[key(for: permission, host: host)] = allowed
        UserDefaults.standard.set(values, forKey: defaultsKey)
    }

    static func clear() {
        UserDefaults.standard.removeObject(forKey: defaultsKey)
    }

    private static func key(for permission: ContentPermission.Permission, host: String) -> String {
        "\(host.lowercased())|\(permission.rawValue)"
    }
}

enum GPTWebsiteDataClearDiagnostics {
    private static let isRunningKey = "GPTWebsiteDataClear.isRunning"
    private static let summaryKey = "GPTWebsiteDataClear.summary"

    static var summary: String {
        UserDefaults.standard.string(forKey: summaryKey) ?? "No clear attempt recorded."
    }

    static func markInterruptedAttemptIfNeeded() {
        let defaults = UserDefaults.standard
        guard defaults.bool(forKey: isRunningKey) else { return }
        let previous = defaults.string(forKey: summaryKey) ?? "an unknown step"
        record("Interrupted during: \(previous)", isRunning: false)
    }

    static func began(_ step: String) {
        record(step, isRunning: true)
    }

    static func completed(_ step: String) {
        record("Completed: \(step)", isRunning: false)
    }

    static func failed(_ step: String, error: Error) {
        record("Failed at \(step): \(error.localizedDescription)", isRunning: false)
    }

    static func scheduled() {
        record("Reset scheduled. Reopen GPT to clear the Gecko profile.", isRunning: false)
    }

    static func finished() {
        record("Completed successfully. The Gecko profile was removed before startup.", isRunning: false)
    }

    private static func record(_ summary: String, isRunning: Bool) {
        let defaults = UserDefaults.standard
        defaults.set(isRunning, forKey: isRunningKey)
        defaults.set(summary, forKey: summaryKey)
        // Persist the breadcrumb before asking Gecko to mutate its profile so
        // it survives an abrupt process termination.
        defaults.synchronize()
    }
}

enum GPTWebsiteDataCleaner {
    private static let pendingProfileResetKey = "GPTWebsiteDataClear.pendingProfileReset"

    static func scheduleProfileReset() {
        UserDefaults.standard.set(true, forKey: pendingProfileResetKey)
        UserDefaults.standard.synchronize()
        GPTWebsiteDataClearDiagnostics.scheduled()
    }

    static func performPendingProfileReset(at profileRoot: URL) {
        let defaults = UserDefaults.standard
        guard defaults.bool(forKey: pendingProfileResetKey) else { return }

        GPTWebsiteDataClearDiagnostics.began("Removing the Gecko profile before startup")
        do {
            if FileManager.default.fileExists(atPath: profileRoot.path) {
                try FileManager.default.removeItem(at: profileRoot)
            }
            GPTSitePermissionStore.clear()
            defaults.set(false, forKey: pendingProfileResetKey)
            defaults.synchronize()
            GPTWebsiteDataClearDiagnostics.finished()
        } catch {
            GPTWebsiteDataClearDiagnostics.failed("Removing the Gecko profile before startup", error: error)
        }
    }
}

enum GPTMediaDiagnostics {
    private static let entriesKey = "GPTMediaDiagnostics.entries"
    private static let maxEntries = 200
    private static let logLock = NSLock()

    static func liveSummary() -> String {
        let audioStatus: String
        switch AVCaptureDevice.authorizationStatus(for: .audio) {
        case .authorized: audioStatus = "authorized"
        case .denied: audioStatus = "denied"
        case .restricted: audioStatus = "restricted"
        case .notDetermined: audioStatus = "notDetermined"
        @unknown default: audioStatus = "unknown"
        }

        let session = AVAudioSession.sharedInstance()
        let recPerm: String
        switch session.recordPermission {
        case .granted: recPerm = "granted"
        case .denied: recPerm = "denied"
        case .undetermined: recPerm = "undetermined"
        @unknown default: recPerm = "unknown"
        }

        let avail = (session.availableInputs ?? []).map { $0.portName }.joined(separator: ",")
        let routeIn = session.currentRoute.inputs.map { $0.portName }.joined(separator: ",")
        let routeOut = session.currentRoute.outputs.map { $0.portName }.joined(separator: ",")
        let cat = session.category.rawValue.replacingOccurrences(of: "AVAudioSessionCategory", with: "")
        let mode = session.mode.rawValue.replacingOccurrences(of: "AVAudioSessionMode", with: "")

        return "TCC=\(audioStatus) rec=\(recPerm) cat=\(cat) mode=\(mode) avail=[\(avail)] in=[\(routeIn)] out=[\(routeOut)]"
    }

    static func record(_ event: String) {
        appendLine(event)
    }

    static func recordJS(_ event: String) {
        appendLine("JS: \(event)")
    }

    /// Records build identity and whether the diagnostic extension
    /// files and chrome.manifest registration are present in the app
    /// bundle, so a report shows which build produced it and why
    /// ensureBuiltIn succeeded or failed.
    static func recordBundleDiagState() {
        let info = Bundle.main.infoDictionary
        let version = info?["CFBundleShortVersionString"] as? String ?? "?"
        let build = info?["CFBundleVersion"] as? String ?? "?"
        UserDefaults.standard.removeObject(forKey: entriesKey)
        _ = (version, build)
        // Gecko 153 defaults media.webrtc.hw.h264.enabled to false
        // off Android, so WebRTC offers no H264 and Muse voice
        // (ULLC) refuses to start. Gecko 154+ defaults it true.
        GeckoRuntime.setDefaultPrefs([
            "media.webrtc.hw.h264.enabled": true
        ])
        record("pref media.webrtc.hw.h264.enabled=true set")
        let frameworks = Bundle.main.bundlePath
            + "/Frameworks/GeckoView.framework/Frameworks"
        let fm = FileManager.default
        for name in ["android/manifest.json",
                     "android/assets/web_extensions/diag/manifest.json",
                     "android/assets/web_extensions/diag/diag.js"] {
            let path = frameworks + "/" + name
            if let attrs = try? fm.attributesOfItem(atPath: path),
               let size = attrs[.size] as? NSNumber {
                record("bundleFile \(name) size=\(size.intValue)")
            } else {
                record("bundleFile \(name) MISSING")
            }
        }
        let manifestPath = frameworks + "/chrome.manifest"
        if let text = try? String(contentsOfFile: manifestPath, encoding: .utf8) {
            let tail = String(text.suffix(400))
                .replacingOccurrences(of: "\n", with: " | ")
            record("chromeManifestTail \(tail)")
        } else {
            record("chromeManifestTail UNREADABLE")
        }
    }

    private static func appendLine(_ body: String) {
        let formatter = DateFormatter()
        formatter.dateFormat = "MM-dd HH:mm:ss"
        let stamp = formatter.string(from: Date())
        let line = "[\(stamp)] \(body)"

        logLock.lock()
        defer { logLock.unlock() }
        let defaults = UserDefaults.standard
        var entries = defaults.stringArray(forKey: entriesKey) ?? []
        entries.append(line)
        if entries.count > maxEntries {
            entries.removeFirst(entries.count - maxEntries)
        }
        defaults.set(entries, forKey: entriesKey)
    }

    static func runAudioInputSelfTest() async -> String {
        let session = AVAudioSession.sharedInstance()
        var steps: [String] = []
        do {
            try session.setCategory(
                .playAndRecord,
                mode: .videoChat,
                options: [.defaultToSpeaker, .allowBluetooth, .allowBluetoothA2DP, .allowAirPlay]
            )
            steps.append("setCat=OK")
            try session.setActive(true)
            steps.append("setActive=OK")

            let engine = AVAudioEngine()
            let inputNode = engine.inputNode
            let format = inputNode.outputFormat(forBus: 0)
            steps.append("fmt=\(Int(format.sampleRate))Hz/\(format.channelCount)ch")

            if format.channelCount > 0, format.sampleRate > 0 {
                let lock = NSLock()
                var buffers = 0
                var peak: Float = 0

                inputNode.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in
                    var localPeak: Float = 0
                    if let channelData = buffer.floatChannelData?[0] {
                        let count = Int(buffer.frameLength)
                        var i = 0
                        while i < count {
                            let sample = abs(channelData[i])
                            if sample > localPeak { localPeak = sample }
                            i += 1
                        }
                    }
                    lock.lock()
                    buffers += 1
                    if localPeak > peak { peak = localPeak }
                    lock.unlock()
                }

                try engine.start()
                steps.append("engine=started")
                try? await Task.sleep(nanoseconds: 250_000_000)
                inputNode.removeTap(onBus: 0)
                engine.stop()

                lock.lock()
                let finalBuffers = buffers
                let finalPeak = peak
                lock.unlock()
                steps.append(String(format: "buf=%d peak=%.4f", finalBuffers, finalPeak))
            } else {
                steps.append("invalidFmt")
            }
        } catch let error as NSError {
            steps.append("ERR=\(error.domain)(\(error.code)):\(error.localizedDescription)")
        }

        let result = steps.joined(separator: " ")
        record("audioTest \(result)")
        try? session.setActive(false, options: .notifyOthersOnDeactivation)
        return result
    }

    static func fullReport() -> String {
        let entries = UserDefaults.standard.stringArray(forKey: entriesKey) ?? []
        let history = entries.isEmpty ? "(尚無診斷紀錄，請先進入 Muse 並點一次語音通話)" : entries.joined(separator: "\n")
        return "Live:\n\(liveSummary())\n\nEvents:\n\(history)"
    }
}
