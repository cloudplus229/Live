import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../jpeg.dart';
import '../models.dart';
import '../navigation.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets/common.dart';
import '../widgets/icons.dart';
import 'login.dart';

class TimelineView extends StatefulWidget {
  const TimelineView({super.key});

  @override
  State<TimelineView> createState() => _TimelineViewState();
}

class _TimelineViewState extends State<TimelineView> {
  List<Post>? _posts;
  int? _next;
  String? _error;
  bool _more = false;
  int _request = 0;

  @override
  void initState() {
    super.initState();
    mainTab.addListener(_onTab);
    _load();
  }

  @override
  void dispose() {
    mainTab.removeListener(_onTab);
    super.dispose();
  }

  void _onTab() {
    if (mainTab.value == MainTab.timeline) _load();
  }

  Future<void> _load() async {
    final request = ++_request;
    try {
      final page = await app.api.posts();
      if (!mounted || request != _request) return;
      setState(() {
        _posts = page.posts;
        _next = page.next;
        _error = null;
      });
    } catch (e) {
      if (!mounted || request != _request) return;
      setState(() => _error = _explain(e));
      if (_posts != null) say(context, _error!);
    }
  }

  Future<void> _older() async {
    final request = _request;
    setState(() => _more = true);
    try {
      final page = await app.api.posts(before: _next);
      if (!mounted || request != _request) return;
      setState(() {
        _posts = [..._posts!, ...page.posts];
        _next = page.next;
      });
    } catch (e) {
      if (mounted) say(context, errorText(e));
    } finally {
      if (mounted) setState(() => _more = false);
    }
  }

  /// เว็บรุ่นเก่าไม่มีที่อยู่นี้
  String _explain(Object e) => e is ApiError && const [404, 405].contains(e.status) ? 'เว็บที่ต่ออยู่ยังเป็นรุ่นเก่า อัปเดตเว็บก่อนจึงจะใช้ Timeline ในแอปได้' : errorText(e);

  @override
  Widget build(BuildContext context) => RefreshIndicator(
    onRefresh: _load,
    child: ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
      padding: const EdgeInsets.fromLTRB(20, 24, 20, 24),
      children: [
        Text('Timeline', style: Theme.of(context).textTheme.headlineMedium),
        const SizedBox(height: 18),
        ListenableBuilder(
          listenable: app,
          builder: (context, _) => app.me != null
              ? PostForm(onPosted: _load)
              : FilledButton(
                  style: secondaryButton,
                  onPressed: () async {
                    if (await requireLogin(context) && mounted) unawaited(_load());
                  },
                  child: const Text('เข้าสู่ระบบเพื่อโพสต์'),
                ),
        ),
        const SizedBox(height: 18),
        ..._list(),
      ],
    ),
  );

  List<Widget> _list() {
    final posts = _posts;
    if (_error != null && posts == null) return [Empty(title: 'โหลดไม่ได้', text: _error!, action: 'ลองใหม่', onAction: _load)];
    if (posts == null) return const [Center(child: CircularProgressIndicator())];
    if (posts.isEmpty) return const [Empty(title: 'ยังไม่มีโพสต์', text: 'โพสต์ข้อความหรือรูปเป็นคนแรกได้เลย')];
    return [
      for (final post in posts) PostCard(post, key: ValueKey(post.id), onDeleted: _load),
      if (_next != null) FilledButton(style: secondaryButton, onPressed: _more ? null : _older, child: const Text('โพสต์เก่ากว่านี้')),
    ];
  }
}

final _compact = FilledButton.styleFrom(
  minimumSize: const Size(44, 44),
  padding: const EdgeInsets.symmetric(horizontal: 18),
  textStyle: const TextStyle(fontFamily: 'Anuphan', letterSpacing: 0, fontSize: 15, fontWeight: FontWeight.w700),
);

class PostForm extends StatefulWidget {
  const PostForm({super.key, required this.onPosted});
  final Future<void> Function() onPosted;

  @override
  State<PostForm> createState() => _PostFormState();
}

class _PostFormState extends State<PostForm> {
  final _text = TextEditingController();
  Uint8List? _image;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  Future<void> _run(Future<void> Function() work) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await work();
    } catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _pick() async {
    final image = await pickPhoto(size: 960);
    if (image != null && mounted) setState(() => _image = image);
  }

  Future<void> _post() async {
    await app.api.sendPost(_text.text, _image);
    if (!mounted) return;
    FocusScope.of(context).unfocus();
    _text.clear();
    setState(() => _image = null);
    await widget.onPosted();
  }

  @override
  Widget build(BuildContext context) {
    OutlineInputBorder border(Color color, [double width = 1]) => OutlineInputBorder(
      borderRadius: BorderRadius.circular(12),
      borderSide: BorderSide(color: color, width: width),
    );
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(color: C.panel, borderRadius: BorderRadius.circular(14)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: 10,
        children: [
          TextField(
            controller: _text,
            minLines: 2,
            maxLines: 8,
            maxLength: maxPostLength,
            readOnly: _busy,
            decoration: InputDecoration(
              counterText: '',
              hintText: 'วันนี้อยากบอกอะไร',
              contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
              border: border(C.edge),
              enabledBorder: border(C.edge),
              focusedBorder: border(C.gem, 2),
            ),
          ),
          if (_image case final image?)
            Align(
              alignment: Alignment.centerLeft,
              child: Stack(
                children: [
                  ClipRRect(
                    borderRadius: BorderRadius.circular(12),
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(maxHeight: 220),
                      child: Image.memory(image, semanticLabel: 'รูปที่เลือก'),
                    ),
                  ),
                  Positioned(
                    top: 6,
                    right: 6,
                    child: RoundButton(Glyph.close, label: 'เอารูปออก', color: C.soft, iconColor: C.text, onPressed: _busy ? null : () => setState(() => _image = null)),
                  ),
                ],
              ),
            ),
          if (_error != null) ErrorLine(_error!),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              TextButton.icon(
                style: TextButton.styleFrom(
                  foregroundColor: C.text,
                  minimumSize: const Size(44, 44),
                  padding: const EdgeInsets.symmetric(horizontal: 4),
                  textStyle: const TextStyle(fontFamily: 'Anuphan', letterSpacing: 0, fontSize: 16, fontWeight: FontWeight.w600),
                ),
                onPressed: _busy ? null : () => _run(_pick),
                icon: const GlyphIcon(Glyph.image),
                label: Text(_image == null ? 'เพิ่มรูป' : 'เปลี่ยนรูป'),
              ),
              ValueListenableBuilder(
                valueListenable: _text,
                builder: (_, value, _) => FilledButton(style: _compact, onPressed: _busy || (value.text.trim().isEmpty && _image == null) ? null : () => _run(_post), child: const Text('โพสต์')),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class PostCard extends StatefulWidget {
  const PostCard(this.post, {super.key, required this.onDeleted});
  final Post post;
  final Future<void> Function() onDeleted;

  @override
  State<PostCard> createState() => _PostCardState();
}

class _PostCardState extends State<PostCard> {
  bool _asking = false, _busy = false;

  Future<void> _delete() async {
    setState(() => _busy = true);
    try {
      await app.api.deletePost(widget.post.id);
      await widget.onDeleted();
    } catch (e) {
      if (mounted) say(context, errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final post = widget.post;
    final second = secondaryButton.merge(_compact);
    return Container(
      padding: const EdgeInsets.only(top: 16, bottom: 18),
      decoration: const BoxDecoration(
        border: Border(top: BorderSide(color: C.line)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: 10,
        children: [
          Row(
            spacing: 8,
            children: [
              Avatar(post.name, image: post.avatar, size: 44),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(post.name, style: const TextStyle(fontWeight: FontWeight.w700)),
                    Text(thaiDateTime(post.createdAt), style: Theme.of(context).textTheme.bodySmall),
                  ],
                ),
              ),
              if (post.roomId case final id?)
                Pill(
                  color: C.coral,
                  textColor: C.ink,
                  onTap: () => openRoom(context, id),
                  child: const Text('กำลังไลฟ์', style: TextStyle(fontSize: 14)),
                ),
            ],
          ),
          if (post.body.isNotEmpty) Text(post.body),
          if (post.image case final image?)
            ClipRRect(
              borderRadius: BorderRadius.circular(14),
              child: Container(
                color: C.panel,
                width: double.infinity,
                constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.7),
                child: Semantics(image: true, label: 'รูปจาก ${post.name}', child: ServerImage(image)),
              ),
            ),
          if (post.canDelete)
            Row(
              mainAxisAlignment: MainAxisAlignment.end,
              spacing: 8,
              children: _asking
                  ? [
                      FilledButton(style: second, onPressed: _busy ? null : () => setState(() => _asking = false), child: const Text('ยกเลิก')),
                      FilledButton(
                        style: _compact.copyWith(backgroundColor: const WidgetStatePropertyAll(C.danger), foregroundColor: const WidgetStatePropertyAll(Colors.white)),
                        onPressed: _busy ? null : _delete,
                        child: const Text('ยืนยันลบ'),
                      ),
                    ]
                  : [
                      FilledButton(
                        style: second,
                        onPressed: () => setState(() => _asking = true),
                        child: Text('ลบ', semanticsLabel: 'ลบโพสต์ของ ${post.name}'),
                      ),
                    ],
            ),
        ],
      ),
    );
  }
}
