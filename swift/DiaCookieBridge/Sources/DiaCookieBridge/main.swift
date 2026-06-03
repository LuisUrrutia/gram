import Foundation
import SweetCookieKit

struct BridgeOptions {
  var domain = "instagram.com"
  var profile: String?
}

struct OutputCookie: Encodable {
  let domain: String
  let name: String
  let value: String
  let path: String
  let expires: Double?
  let isSecure: Bool
  let isHTTPOnly: Bool
}

enum BridgeError: Error, CustomStringConvertible {
  case missingValue(String)
  case unknownOption(String)

  var description: String {
    switch self {
    case let .missingValue(option):
      "Missing value for \(option)."
    case let .unknownOption(option):
      "Unknown option \(option)."
    }
  }
}

func parseOptions(_ arguments: [String]) throws -> BridgeOptions {
  var options = BridgeOptions()
  var index = 0

  while index < arguments.count {
    let argument = arguments[index]
    switch argument {
    case "--domain":
      guard index + 1 < arguments.count else { throw BridgeError.missingValue(argument) }
      options.domain = arguments[index + 1]
      index += 2
    case "--profile":
      guard index + 1 < arguments.count else { throw BridgeError.missingValue(argument) }
      options.profile = arguments[index + 1]
      index += 2
    default:
      throw BridgeError.unknownOption(argument)
    }
  }

  return options
}

func outputCookies(for options: BridgeOptions) throws -> [OutputCookie] {
  let client = BrowserCookieClient()
  let query = BrowserCookieQuery(domains: [options.domain], domainMatch: .contains)
  let storeRecords = try client.records(
    matching: query,
    in: Browser.dia,
    logger: { message in
      FileHandle.standardError.write(Data("DiaCookieBridge: \(message)\n".utf8))
    }
  )
  let matchingStoreRecords = storeRecords.filter { records in
    guard let profile = options.profile else { return true }
    return records.store.profile.name == profile || records.store.profile.id.hasSuffix("/\(profile)")
  }

  return matchingStoreRecords.flatMap(\.records).map { cookie in
    OutputCookie(
      domain: cookie.domain,
      name: cookie.name,
      value: cookie.value,
      path: cookie.path,
      expires: cookie.expires?.timeIntervalSince1970,
      isSecure: cookie.isSecure,
      isHTTPOnly: cookie.isHTTPOnly
    )
  }
}

do {
  let options = try parseOptions(Array(CommandLine.arguments.dropFirst()))
  let cookies = try outputCookies(for: options)
  let encoder = JSONEncoder()
  encoder.outputFormatting = [.sortedKeys]
  let data = try encoder.encode(cookies)
  FileHandle.standardOutput.write(data)
  FileHandle.standardOutput.write(Data("\n".utf8))
} catch {
  FileHandle.standardError.write(Data("DiaCookieBridge error: \(error)\n".utf8))
  Foundation.exit(1)
}
