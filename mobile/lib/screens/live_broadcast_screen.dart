// lib/screens/live_broadcast_screen.dart

import 'package:flutter/material.dart';
import 'package:flutter_dotenv/flutter_dotenv.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:rtmp_streaming/rtmp_streaming.dart';
import '../config/app_colors.dart';
import '../models/live_session.dart';
import '../providers/live_session_provider.dart';
import '../services/broadcast_stream_manager.dart';

/// Shown to the pastor while their session is LIVE.
/// LIVE_BROADCAST_ENABLED=true (+ settings configured): camera preview and
/// RTMPS push to Facebook. Otherwise: Stage 1 status screen with End Live.
class LiveBroadcastScreen extends ConsumerStatefulWidget {
  const LiveBroadcastScreen({super.key});

  @override
  ConsumerState<LiveBroadcastScreen> createState() => _LiveBroadcastScreenState();
}

class _LiveBroadcastScreenState extends ConsumerState<LiveBroadcastScreen> {
  BroadcastStreamManager? _manager;
  bool _ending = false;
  late final bool _flagOn = dotenv.env['LIVE_BROADCAST_ENABLED'] == 'true';

  @override
  void initState() {
    super.initState();
    final session = ref.read(pastorLiveProvider);
    final creds = session?.rtmpServerUrl != null && session?.rtmpStreamKey != null;
    if (_flagOn && creds) {
      final manager = BroadcastStreamManager();
      _manager = manager;
      manager.start(
        serverUrl: session!.rtmpServerUrl!,
        streamKey: session.rtmpStreamKey!,
      );
    }
  }

  Future<void> _endLive() async {
    // Confirm BEFORE anything stops so the stream stays up while the
    // pastor decides: keep the recording, wipe it, or keep streaming.
    final choice = await showDialog<String>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('End the live service?'),
        content: const Text(
          'Viewers are watching right now. Keep the recording in Past Services, '
          'or end without saving it.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, 'cancel'),
            child: const Text('Cancel'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, 'discard'),
            style: TextButton.styleFrom(foregroundColor: AppColors.error),
            child: const Text('End without saving'),
          ),
          ElevatedButton(
            onPressed: () => Navigator.pop(dialogContext, 'save'),
            style: ElevatedButton.styleFrom(backgroundColor: AppColors.error),
            child: const Text('Save & end'),
          ),
        ],
      ),
    );
    if (choice == null || choice == 'cancel') return;

    setState(() => _ending = true);
    try {
      await _manager?.shutdown();
      final discarded = await ref
          .read(pastorLiveProvider.notifier)
          .endLive(discardRecording: choice == 'discard');
      if (!mounted) return;
      final messenger = ScaffoldMessenger.of(context);
      Navigator.pop(context);
      if (choice == 'discard') {
        final message = discarded == null
            ? 'Ended — but this server cannot discard recordings yet (backend update needed).'
            : discarded < 1
                ? 'Ended — but the recording could not be discarded. Check the media server config.'
                : 'Ended without saving.';
        messenger.showSnackBar(SnackBar(content: Text(message)));
      }
    } catch (e) {
      if (mounted) {
        setState(() => _ending = false);
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Could not end the live session. Try again.')),
        );
      }
    }
  }

  @override
  void dispose() {
    _manager?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(pastorLiveProvider);
    final manager = _manager;

    return PopScope(
      canPop: false, // avoid accidentally leaving a live session running
      child: Scaffold(
        appBar: AppBar(
          backgroundColor: AppColors.primary,
          title: Row(
            children: [
              Container(
                width: 8,
                height: 8,
                margin: const EdgeInsets.only(right: 8),
                decoration: const BoxDecoration(color: AppColors.error, shape: BoxShape.circle),
              ),
              const Text('LIVE'),
            ],
          ),
          automaticallyImplyLeading: false,
        ),
        body: manager == null
            ? SafeArea(
                child: Padding(
                  padding: const EdgeInsets.all(20),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      ..._statusPreview(session),
                      const SizedBox(height: 16),
                      Text(
                        session?.title ?? 'Live session',
                        style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: AppColors.primary),
                      ),
                      const Spacer(),
                      _endLiveButton(),
                    ],
                  ),
                ),
              )
            : Stack(
                fit: StackFit.expand,
                children: [
                  const ColoredBox(color: Color(0xFF2B2B2B)),
                  ListenableBuilder(
                    listenable: manager,
                    builder: (context, _) {
                      final controller = manager.controller;
                      final ready = controller != null && controller.value.isInitialized == true;
                      if (!ready) {
                        return const Center(
                          child: CircularProgressIndicator(color: Colors.white54),
                        );
                      }
                      return CameraPreview(controller);
                    },
                  ),
                  // Scrim so the controls stay readable over any scene.
                  const IgnorePointer(
                    child: DecoratedBox(
                      decoration: BoxDecoration(
                        gradient: LinearGradient(
                          begin: Alignment.topCenter,
                          end: Alignment.bottomCenter,
                          colors: [
                            Colors.transparent,
                            Colors.transparent,
                            Color(0xB3000000),
                          ],
                          stops: [0.0, 0.5, 1.0],
                        ),
                      ),
                      child: SizedBox.expand(),
                    ),
                  ),
                  SafeArea(
                    child: Padding(
                      padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          const Spacer(),
                          _statusLine(manager),
                          const SizedBox(height: 10),
                          Text(
                            session?.title ?? 'Live session',
                            textAlign: TextAlign.center,
                            style: const TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.w700,
                              color: Colors.white,
                            ),
                          ),
                          const SizedBox(height: 12),
                          _qualityRow(manager),
                          const SizedBox(height: 16),
                          _endLiveButton(),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
      ),
    );
  }

  Widget _endLiveButton() {
    return ElevatedButton.icon(
      onPressed: _ending ? null : _endLive,
      icon: _ending
          ? const SizedBox(
              width: 16,
              height: 16,
              child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
            )
          : const Icon(Icons.stop_circle_outlined),
      label: Text(_ending ? 'Ending...' : 'End Live'),
      style: ElevatedButton.styleFrom(
        backgroundColor: AppColors.error,
        padding: const EdgeInsets.symmetric(vertical: 16),
      ),
    );
  }

  List<Widget> _statusPreview(LiveSession? session) {
    // In-app watching never depends on Facebook: members watch the HLS
    // stream regardless of any Facebook link or relay configuration.
    final notConfigured = _flagOn && session?.rtmpServerUrl == null;
    final canWatchInApp = session?.playbackUrl != null;
    return [
      Container(
        height: 180,
        decoration: BoxDecoration(
          color: const Color(0xFF2B2B2B),
          borderRadius: BorderRadius.circular(12),
        ),
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Text(
              notConfigured
                  ? 'Live streaming is not set up on the server yet.\nMembers can watch as soon as it is.'
                  : canWatchInApp
                      ? 'You are live.\nMembers are watching inside the app.'
                      : 'You are live.\nMembers will see the Live Now banner.',
              textAlign: TextAlign.center,
              style: const TextStyle(color: Colors.white54, fontSize: 13),
            ),
          ),
        ),
      ),
    ];
  }

  Widget _statusLine(BroadcastStreamManager manager) {
    final (color, text) = switch (manager.phase) {
      BroadcastPhase.initializing => (Colors.white54, manager.statusMessage ?? 'Starting…'),
      BroadcastPhase.live => (AppColors.success, 'LIVE · ${manager.quality}'),
      BroadcastPhase.reconnecting => (Colors.amber, manager.statusMessage ?? 'Reconnecting…'),
      BroadcastPhase.error => (AppColors.error, manager.statusMessage ?? 'Streaming error'),
    };
    return Text(
      text,
      textAlign: TextAlign.center,
      style: TextStyle(color: color, fontSize: 12, fontWeight: FontWeight.w600),
    );
  }

  Widget _qualityRow(BroadcastStreamManager manager) {
    return ListenableBuilder(
      listenable: manager,
      builder: (context, _) {
        return Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const Text('Quality:', style: TextStyle(fontSize: 12, color: Colors.white70)),
            const SizedBox(width: 8),
            for (final q in const ['360p', '480p'])
              Padding(
                padding: const EdgeInsets.only(right: 8),
                child: ChoiceChip(
                  label: Text(q),
                  selected: manager.quality == q,
                  onSelected: (_) => manager.setQuality(q),
                ),
              ),
          ],
        );
      },
    );
  }
}
