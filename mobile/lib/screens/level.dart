import 'package:material_ui/material_ui.dart';

import '../models.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets/common.dart';

class LevelView extends StatelessWidget {
  const LevelView(this.me, {super.key});
  final Me me;

  @override
  Widget build(BuildContext context) {
    final Me(:level, :coinsSent, :levelSteps) = me;
    return RefreshIndicator(
      onRefresh: app.refresh,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(20, 24, 20, 24),
        children: [
          Text('Level ${number(level)}', style: Theme.of(context).textTheme.headlineMedium),
          const SizedBox(height: 18),
          if (levelSteps case [final from, final to, ...]) ...[
            LinearProgressIndicator(
              value: (coinsSent - from) / (to - from),
              minHeight: 14,
              borderRadius: BorderRadius.circular(7),
              color: C.coral,
              backgroundColor: C.soft,
              semanticsLabel: 'ความคืบหน้าไป Level ${number(level + 1)}',
            ),
            const SizedBox(height: 8),
            Text.rich(
              TextSpan(
                children: [
                  const TextSpan(text: 'อีก '),
                  TextSpan(
                    text: number(to - coinsSent),
                    style: const TextStyle(fontWeight: FontWeight.w700),
                  ),
                  TextSpan(text: ' เหรียญถึง Level ${number(level + 1)}'),
                ],
              ),
            ),
            const SizedBox(height: 18),
            Text('Level เพิ่มจากเหรียญที่ใช้ส่งของขวัญทั้งหมด คุณส่งไปแล้ว ${number(coinsSent)} เหรียญ', style: const TextStyle(color: C.muted)),
            const SizedBox(height: 18),
            for (final (i, step) in levelSteps.skip(1).indexed) StatRow('Level ${number(level + 1 + i)}', '${number(step)} เหรียญ'),
          ] else
            const Text('Level เพิ่มจากเหรียญที่ใช้ส่งของขวัญทั้งหมด', style: TextStyle(color: C.muted)),
        ],
      ),
    );
  }
}
