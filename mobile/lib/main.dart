import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import 'screens/home.dart';
import 'screens/server.dart';
import 'state.dart';
import 'theme.dart';
import 'webrtc.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);
  LicenseRegistry.addLicense(() async* {
    yield LicenseEntryWithLineBreaks(const ['Anuphan'], await rootBundle.loadString('assets/fonts/OFL.txt'));
  });
  app.load();
  prepareVideo();
  runApp(const LiveApp());
}

class LiveApp extends StatelessWidget {
  const LiveApp({super.key});

  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'Live',
    theme: theme,
    debugShowCheckedModeBanner: false,
    locale: const Locale('th'),
    supportedLocales: const [Locale('th')],
    localizationsDelegates: GlobalMaterialLocalizations.delegates,
    // ไอคอนแถบสถานะสีเข้มบนพื้นขาว หน้าวิดีโอเปลี่ยนเป็นสีขาวเอง
    builder: (_, child) => AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.dark.copyWith(statusBarColor: Colors.transparent),
      child: child!,
    ),
    home: ListenableBuilder(
      listenable: app,
      builder: (_, _) => !app.ready
          ? const Scaffold(
              body: Center(child: Icon(Icons.videocam_rounded, size: 72, color: C.coral)),
            )
          : app.hasServer
          ? const MainScreen()
          : const ServerScreen(),
    ),
  );
}
