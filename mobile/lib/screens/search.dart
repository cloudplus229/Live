import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../models.dart';
import '../navigation.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets/common.dart';
import '../widgets/icons.dart';
import '../widgets/room_card.dart';
import '../widgets/tab_bar.dart';
import 'watch.dart';

class SearchScreen extends StatefulWidget {
  const SearchScreen({super.key, this.first = ''});

  /// คำที่ค้นทันทีเมื่อเปิด
  final String first;

  @override
  State<SearchScreen> createState() => _SearchScreenState();
}

class _SearchScreenState extends State<SearchScreen> {
  late final _text = TextEditingController(text: widget.first);
  String _searched = '';
  List<Room> _rooms = const [];
  bool _busy = false;
  String? _error;
  int _request = 0;

  @override
  void initState() {
    super.initState();
    if (widget.first.isNotEmpty) _search();
  }

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  Future<void> _search() async {
    final text = _text.text.trim();
    final request = ++_request;
    setState(() {
      _searched = text;
      _rooms = const [];
      _error = null;
      _busy = text.isNotEmpty;
    });
    if (text.isEmpty) return;
    try {
      final rooms = await app.api.rooms(search: text);
      if (mounted && request == _request) setState(() => _rooms = rooms);
    } catch (e) {
      if (mounted && request == _request) setState(() => _error = errorText(e));
    } finally {
      if (mounted && request == _request) setState(() => _busy = false);
    }
  }

  void _submit() {
    FocusScope.of(context).unfocus();
    unawaited(_search());
  }

  @override
  Widget build(BuildContext context) {
    OutlineInputBorder border(Color color, [double width = 1]) => OutlineInputBorder(
      borderRadius: BorderRadius.circular(22),
      borderSide: BorderSide(color: color, width: width),
    );
    return Scaffold(
      bottomNavigationBar: const MainTabBar(),
      body: SafeArea(
        bottom: false,
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.all(10),
              child: Row(
                spacing: 8,
                children: [
                  RoundButton(Glyph.back, label: 'กลับหน้าแรก', color: C.soft, iconColor: C.text, onPressed: () => Navigator.pop(context)),
                  Expanded(
                    child: TextField(
                      controller: _text,
                      autofocus: widget.first.isEmpty,
                      maxLength: maxSearchLength,
                      textInputAction: TextInputAction.search,
                      onSubmitted: (_) => _submit(),
                      decoration: InputDecoration(
                        counterText: '',
                        hintText: 'ชื่อห้องหรือชื่อผู้ไลฟ์',
                        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
                        border: border(C.edge),
                        enabledBorder: border(C.edge),
                        focusedBorder: border(C.gem, 2),
                      ),
                    ),
                  ),
                  RoundButton(Glyph.search, label: 'ค้นหา', color: C.soft, iconColor: C.text, onPressed: _submit),
                ],
              ),
            ),
            Expanded(child: _results()),
          ],
        ),
      ),
    );
  }

  Widget _results() {
    if (_busy) return const Center(child: CircularProgressIndicator());
    if (_error != null) return Empty(title: 'ค้นไม่ได้', text: _error!, action: 'ลองใหม่', onAction: _search);
    if (_rooms.isEmpty) {
      return _searched.isEmpty ? const Empty(text: 'ค้นหาห้องที่กำลังไลฟ์อยู่') : Empty(title: 'ไม่พบไลฟ์ที่ตรงกับ “$_searched”', text: 'ค้นได้เฉพาะห้องที่กำลังไลฟ์อยู่');
    }
    return CustomScrollView(slivers: [RoomGrid(_rooms, onOpen: (room) => openPage(context, WatchScreen(room)))]);
  }
}
