// swift-tools-version: 6.0
import PackageDescription

let package = Package(
  name: "DiaCookieBridge",
  platforms: [.macOS(.v14)],
  products: [
    .executable(name: "DiaCookieBridge", targets: ["DiaCookieBridge"])
  ],
  dependencies: [
    .package(url: "https://github.com/steipete/SweetCookieKit.git", from: "0.4.1")
  ],
  targets: [
    .executableTarget(
      name: "DiaCookieBridge",
      dependencies: [
        .product(name: "SweetCookieKit", package: "SweetCookieKit")
      ]
    )
  ]
)
