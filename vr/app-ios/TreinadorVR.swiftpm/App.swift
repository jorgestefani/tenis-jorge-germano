import SwiftUI

@main
struct TreinadorVRApp: App {
    var body: some Scene {
        WindowGroup {
            VRView()
                .ignoresSafeArea()
                .statusBarHidden(true)
                .persistentSystemOverlays(.hidden)
        }
    }
}

struct VRView: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> VRController { VRController() }
    func updateUIViewController(_ controller: VRController, context: Context) {}
}
