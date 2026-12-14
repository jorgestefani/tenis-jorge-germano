// swift-tools-version: 5.9

// Treinador VR — app do iPhone (abra este pacote no Xcode do Mac)
import PackageDescription
import AppleProductTypes

let package = Package(
    name: "TreinadorVR",
    platforms: [
        .iOS("17.0")
    ],
    products: [
        .iOSApplication(
            name: "Treinador VR",
            targets: ["AppModule"],
            bundleIdentifier: "br.jorgestefani.treinadorvr",
            displayVersion: "1.0",
            bundleVersion: "1",
            appIcon: .placeholder(icon: .sun),
            accentColor: .presetColor(.orange),
            supportedDeviceFamilies: [
                .phone
            ],
            supportedInterfaceOrientations: [
                .landscapeRight,
                .landscapeLeft
            ],
            capabilities: [
                .camera(purposeString: "A câmera de trás mede quanto você anda na quadra."),
                .bluetoothAlways(purposeString: "O Bluetooth recebe os movimentos do sensor da raquete.")
            ]
        )
    ],
    targets: [
        .executableTarget(
            name: "AppModule",
            path: "."
        )
    ]
)
