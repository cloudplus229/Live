import 'package:material_ui/material_ui.dart';

import '../models.dart';
import '../theme.dart';
import 'common.dart';
import 'icons.dart';

/// ตารางการ์ดไลฟ์สองคอลัมน์ ใช้ในหน้าแรกและหน้าค้นหา
class RoomGrid extends StatelessWidget {
  const RoomGrid(this.rooms, {super.key, required this.onOpen});
  final List<Room> rooms;
  final void Function(Room room) onOpen;

  @override
  Widget build(BuildContext context) => SliverPadding(
    padding: const EdgeInsets.fromLTRB(10, 0, 10, 16),
    sliver: SliverGrid.builder(
      gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(maxCrossAxisExtent: 300, mainAxisSpacing: 8, crossAxisSpacing: 8, childAspectRatio: 1 / 1.08),
      itemCount: rooms.length,
      itemBuilder: (_, i) => RoomCard(rooms[i], onTap: () => onOpen(rooms[i])),
    ),
  );
}

class RoomCard extends StatelessWidget {
  const RoomCard(this.room, {super.key, required this.onTap});
  final Room room;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final letter = ColoredBox(
      color: C.sky,
      child: Center(
        child: Text(
          initial(room.hostName),
          style: const TextStyle(fontSize: 56, height: 1.5, fontWeight: FontWeight.w700, color: C.ink),
        ),
      ),
    );
    final noCover = room.hostAvatar == null ? letter : ServerImage(room.hostAvatar!, fit: BoxFit.cover, fallback: letter);
    return Material(
      color: C.stage,
      borderRadius: BorderRadius.circular(12),
      clipBehavior: Clip.antiAlias,
      child: Stack(
        fit: StackFit.expand,
        children: [
          if (room.coverPath case final cover?) ServerImage(cover, fit: BoxFit.cover, fallback: noCover) else noCover,
          const DecoratedBox(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: [Color(0x99120A26), Color(0x00120A26), Color(0x00120A26), Color(0xCC120A26)],
                stops: [0, 0.34, 0.5, 1],
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(8, 8, 8, 6),
            child: DefaultTextStyle.merge(
              style: const TextStyle(color: Colors.white, fontSize: 13, fontWeight: FontWeight.w600),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    spacing: 6,
                    children: [
                      Avatar(room.hostName, image: room.hostAvatar, size: 28, ring: true),
                      Expanded(child: Text(room.hostName, maxLines: 1, overflow: TextOverflow.ellipsis)),
                      Row(
                        mainAxisSize: MainAxisSize.min,
                        spacing: 5,
                        children: [
                          const GlyphIcon(Glyph.eye, size: 15, color: Colors.white),
                          Text(number(room.viewers), semanticsLabel: 'ผู้ชม ${number(room.viewers)} คน'),
                        ],
                      ),
                    ],
                  ),
                  const Spacer(),
                  Text(
                    room.title,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontSize: 15, height: 1.6, fontWeight: FontWeight.w700),
                  ),
                ],
              ),
            ),
          ),
          Material(
            type: MaterialType.transparency,
            child: InkWell(onTap: onTap),
          ),
        ],
      ),
    );
  }
}
