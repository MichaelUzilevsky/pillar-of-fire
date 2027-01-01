import ExpoModulesCore
import ValhallaRouter

internal final class RouterNotOpenException: Exception, @unchecked Sendable {
  override var reason: String { "The offline router is not open" }
}

internal final class RouterFilesException: GenericException<String>, @unchecked Sendable {
  override var reason: String { "The offline router could not start: \(param)" }
}

/// Runs the Valhalla router on the phone. Requests and answers are Valhalla's own JSON.
public final class PillarOfFireValhallaModule: Module {
  private let queue = DispatchQueue(label: "pillaroffire.valhalla", qos: .userInitiated)
  private var router: ValhallaWrapper?

  public func definition() -> ModuleDefinition {
    Name("PillarOfFireValhalla")

    AsyncFunction("open") { (tilesUri: URL, elevationUri: URL) in
      self.router?.close()
      self.router = nil
      let config = try Self.writeConfig(tiles: tilesUri.path, elevation: elevationUri.path)
      do {
        self.router = try ValhallaWrapper(configPath: config)
      } catch {
        throw RouterFilesException((error as NSError).domain)
      }
    }.runOnQueue(queue)

    AsyncFunction("route") { (request: String) -> String in
      guard let router = self.router else { throw RouterNotOpenException() }
      return router.route(request)
    }.runOnQueue(queue)

    AsyncFunction("height") { (request: String) -> String in
      guard let router = self.router else { throw RouterNotOpenException() }
      return router.height(request)
    }.runOnQueue(queue)

    AsyncFunction("traceAttributes") { (request: String) -> String in
      guard let router = self.router else { throw RouterNotOpenException() }
      return router.traceAttributes(request)
    }.runOnQueue(queue)

    AsyncFunction("close") {
      self.router?.close()
      self.router = nil
    }.runOnQueue(queue)
  }

  /// The app's folder moves on every reinstall, so the settings file is written fresh each time.
  private static func writeConfig(tiles: String, elevation: String) throws -> String {
    guard let bundleUrl = Bundle.main.url(forResource: "PillarOfFireValhallaData", withExtension: "bundle"),
          let data = Bundle(url: bundleUrl),
          let defaults = data.url(forResource: "default", withExtension: "json"),
          let zones = data.url(forResource: "tzdata", withExtension: nil)
    else { throw RouterFilesException("its settings are missing from the app") }

    let files = FileManager.default
    guard files.fileExists(atPath: tiles) else { throw RouterFilesException("the routing file is missing") }

    let library = try files.url(for: .libraryDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
    let installedZones = library.appendingPathComponent("tzdata")
    if !files.fileExists(atPath: installedZones.path) {
      try files.copyItem(at: zones, to: installedZones)
    }

    guard var config = try JSONSerialization.jsonObject(with: Data(contentsOf: defaults)) as? [String: Any],
          var mjolnir = config["mjolnir"] as? [String: Any]
    else { throw RouterFilesException("its settings are unreadable") }
    mjolnir["tile_extract"] = tiles
    config["mjolnir"] = mjolnir
    config["additional_data"] = ["elevation": elevation]

    let target = library.appendingPathComponent("pillar-of-fire-router.json")
    try JSONSerialization.data(withJSONObject: config).write(to: target, options: .atomic)
    return target.path
  }
}
