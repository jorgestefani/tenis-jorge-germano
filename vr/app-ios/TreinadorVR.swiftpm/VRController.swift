import UIKit
import WebKit
import ARKit
import CoreBluetooth
import simd

/// Mostra a página do treinador em tela cheia e entrega para ela:
/// - a posição e a direção da cabeça, medidas pela câmera de trás (ARKit);
/// - os pacotes do sensor da raquete, pelo Bluetooth do próprio app.
final class VRController: UIViewController {
    private let pageURL = URL(string: "https://jorgestefani.github.io/tenis-jorge-germano/vr/?app=1")!
    private let svcUUID = CBUUID(string: "6e7a0001-2c1d-4b3a-9f8e-7a6b5c4d3e2f")
    private let chrUUID = CBUUID(string: "6e7a0002-2c1d-4b3a-9f8e-7a6b5c4d3e2f")

    private var web: WKWebView!
    private let session = ARSession()
    private var link: CADisplayLink?

    // última leitura da câmera
    private var pose: (p: SIMD3<Float>, q: simd_quatf)?
    private var tracking = "iniciando"
    // pacotes da raquete que chegaram desde o último quadro
    private var packets: [[UInt8]] = []
    private var sending = false
    private var pageLoaded = false

    private var central: CBCentralManager?
    private var racket: CBPeripheral?
    private var wantRacket = false

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black

        let content = WKUserContentController()
        content.add(WeakHandler(self), name: "tvr")
        content.addUserScript(WKUserScript(source: "window.__nativeApp = true;",
                                           injectionTime: .atDocumentStart, forMainFrameOnly: true))
        let config = WKWebViewConfiguration()
        config.userContentController = content
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []

        web = WKWebView(frame: view.bounds, configuration: config)
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.isOpaque = false
        web.backgroundColor = .black
        web.scrollView.backgroundColor = .black
        web.scrollView.isScrollEnabled = false
        web.scrollView.bounces = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.navigationDelegate = self
        view.addSubview(web)

        var request = URLRequest(url: pageURL)
        request.cachePolicy = .reloadIgnoringLocalCacheData
        web.load(request)

        session.delegate = self
        UIApplication.shared.isIdleTimerDisabled = true
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        startCamera()
        if link == nil {
            let l = CADisplayLink(target: self, selector: #selector(tick))
            l.preferredFrameRateRange = CAFrameRateRange(minimum: 30, maximum: 60, preferred: 60)
            l.add(to: .main, forMode: .common)
            link = l
        }
    }

    override func viewWillDisappear(_ animated: Bool) {
        super.viewWillDisappear(animated)
        session.pause()
    }

    override var prefersStatusBarHidden: Bool { true }
    override var prefersHomeIndicatorAutoHidden: Bool { true }

    private func startCamera() {
        guard ARWorldTrackingConfiguration.isSupported else { tracking = "sem câmera"; return }
        let config = ARWorldTrackingConfiguration()
        config.worldAlignment = .gravity
        session.run(config, options: [.resetTracking, .removeExistingAnchors])
    }

    private var orientation: UIInterfaceOrientation {
        view.window?.windowScene?.interfaceOrientation ?? .landscapeRight
    }

    /// Um quadro por vez: manda para a página a posição da cabeça e os pacotes da raquete.
    @objc private func tick() {
        guard pageLoaded, !sending else { return }
        if pose == nil && packets.isEmpty { return }
        var js = "window.__native && window.__native.frame("
        if let pose {
            js += String(format: "%.4f,%.4f,%.4f,%.5f,%.5f,%.5f,%.5f,",
                         pose.p.x, pose.p.y, pose.p.z,
                         pose.q.imag.x, pose.q.imag.y, pose.q.imag.z, pose.q.real)
        } else {
            js += "0,0,0,null,null,null,null,"
        }
        if packets.isEmpty {
            js += "null,"
        } else {
            js += "[" + packets.map { "[" + $0.map(String.init).joined(separator: ",") + "]" }.joined(separator: ",") + "],"
            packets.removeAll(keepingCapacity: true)
        }
        js += "'\(tracking)')"
        sending = true
        web.evaluateJavaScript(js) { [weak self] _, _ in self?.sending = false }
    }

    private func sendBluetooth(_ state: String, _ name: String = "") {
        guard pageLoaded else { return }
        let safeName = name.replacingOccurrences(of: "'", with: "")
        web.evaluateJavaScript("window.__native && window.__native.bt('\(state)','\(safeName)')", completionHandler: nil)
    }

    fileprivate func handle(_ body: Any) {
        guard let dict = body as? [String: Any], let cmd = dict["cmd"] as? String else { return }
        if cmd == "connect" { connectRacket() }
    }

    private func connectRacket() {
        wantRacket = true
        if central == nil {
            central = CBCentralManager(delegate: self, queue: .main)   // pede a permissão do Bluetooth
        } else if central?.state == .poweredOn {
            scan()
        } else {
            sendBluetooth("off")
        }
    }

    private func scan() {
        guard let central else { return }
        if let racket, racket.state == .connected { sendBluetooth("connected", racket.name ?? "Raquete"); return }
        sendBluetooth("searching")
        central.scanForPeripherals(withServices: nil, options: nil)
    }
}

// MARK: - página
extension VRController: WKNavigationDelegate {
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        pageLoaded = true
        if let racket, racket.state == .connected { sendBluetooth("connected", racket.name ?? "Raquete") }
    }
    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        pageLoaded = false
    }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        let html = """
        <html><body style="background:#000;color:#fff;font:20px -apple-system;padding:40px">
        <h2>Sem internet</h2><p>O treinador precisa da internet na primeira vez para abrir a página.
        Conecte o Wi-Fi e feche e abra o app de novo.</p></body></html>
        """
        webView.loadHTMLString(html, baseURL: nil)
    }
}

/// Evita que a página prenda o controlador na memória.
private final class WeakHandler: NSObject, WKScriptMessageHandler {
    weak var owner: VRController?
    init(_ owner: VRController) { self.owner = owner }
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        owner?.handle(message.body)
    }
}

// MARK: - câmera (posição da cabeça)
extension VRController: ARSessionDelegate {
    func session(_ session: ARSession, didUpdate frame: ARFrame) {
        let camera = frame.camera
        switch camera.trackingState {
        case .normal: tracking = "normal"
        case .notAvailable: tracking = "parado"
        case .limited: tracking = "limitado"
        }
        // posição e direção da tela (−Z para a frente, Y para cima), já com o celular deitado
        let m = camera.viewMatrix(for: orientation).inverse
        let r = simd_float3x3(SIMD3(m.columns.0.x, m.columns.0.y, m.columns.0.z),
                              SIMD3(m.columns.1.x, m.columns.1.y, m.columns.1.z),
                              SIMD3(m.columns.2.x, m.columns.2.y, m.columns.2.z))
        pose = (SIMD3(m.columns.3.x, m.columns.3.y, m.columns.3.z), simd_quatf(r).normalized)
    }

    func session(_ session: ARSession, didFailWithError error: Error) {
        tracking = "sem câmera"
    }

    func sessionInterruptionEnded(_ session: ARSession) {
        startCamera()
    }
}

// MARK: - Bluetooth (sensor da raquete)
extension VRController: CBCentralManagerDelegate, CBPeripheralDelegate {
    func centralManagerDidUpdateState(_ central: CBCentralManager) {
        if central.state == .poweredOn {
            if wantRacket { scan() }
        } else {
            sendBluetooth("off")
        }
    }

    func centralManager(_ central: CBCentralManager, didDiscover peripheral: CBPeripheral,
                        advertisementData: [String: Any], rssi RSSI: NSNumber) {
        let services = advertisementData[CBAdvertisementDataServiceUUIDsKey] as? [CBUUID] ?? []
        let name = peripheral.name ?? (advertisementData[CBAdvertisementDataLocalNameKey] as? String) ?? ""
        guard services.contains(svcUUID) || name.hasPrefix("Raquete") else { return }
        central.stopScan()
        racket = peripheral
        peripheral.delegate = self
        central.connect(peripheral, options: nil)
    }

    func centralManager(_ central: CBCentralManager, didConnect peripheral: CBPeripheral) {
        peripheral.discoverServices([svcUUID])
    }

    func centralManager(_ central: CBCentralManager, didFailToConnect peripheral: CBPeripheral, error: Error?) {
        scan()
    }

    func centralManager(_ central: CBCentralManager, didDisconnectPeripheral peripheral: CBPeripheral, error: Error?) {
        sendBluetooth("disconnected")
        central.connect(peripheral, options: nil)   // volta sozinho quando a placa religar
    }

    func peripheral(_ peripheral: CBPeripheral, didDiscoverServices error: Error?) {
        guard let service = peripheral.services?.first(where: { $0.uuid == svcUUID }) else { return }
        peripheral.discoverCharacteristics([chrUUID], for: service)
    }

    func peripheral(_ peripheral: CBPeripheral, didDiscoverCharacteristicsFor service: CBService, error: Error?) {
        guard let chr = service.characteristics?.first(where: { $0.uuid == chrUUID }) else { return }
        peripheral.setNotifyValue(true, for: chr)
        sendBluetooth("connected", peripheral.name ?? "Raquete")
    }

    func peripheral(_ peripheral: CBPeripheral, didUpdateValueFor characteristic: CBCharacteristic, error: Error?) {
        guard let data = characteristic.value, data.count >= 18 else { return }
        if packets.count > 40 { packets.removeFirst(packets.count - 40) }
        packets.append([UInt8](data))
    }
}
