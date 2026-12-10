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
    private static let maxEntries = 25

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
        let formatter = DateFormatter()
        formatter.dateFormat = "MM-dd HH:mm:ss"
        let stamp = formatter.string(from: Date())
        let line = "[\(stamp)] \(event) | \(liveSummary())"

        let defaults = UserDefaults.standard
        var entries = defaults.stringArray(forKey: entriesKey) ?? []
        entries.append(line)
        if entries.count > maxEntries {
            entries.removeFirst(entries.count - maxEntries)
        }
        defaults.set(entries, forKey: entriesKey)
    }

    static func fullReport() -> String {
        let entries = UserDefaults.standard.stringArray(forKey: entriesKey) ?? []
        let history = entries.isEmpty ? "(尚無權限紀錄，請先點一次語音通話)" : entries.joined(separator: "\n")
        return "Live:\n\(liveSummary())\n\nEvents:\n\(history)"
    }
}
