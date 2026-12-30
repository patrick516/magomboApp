// lib/screens/live_viewer_screen.dart

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';
import '../config/app_colors.dart';
import '../models/live_session.dart';
import '../providers/live_session_provider.dart';
import 'live_hls_player.dart';

/// Members watch here. Priority: in-app HLS player (self-hosted stream),
/// then the pastor's Facebook link, then a "coming soon" placeholder.
/// The session is re-checked on open so a banner tapped just as the
/// service ended closes gracefully instead of playing a dead stream.
class LiveViewerScreen extends ConsumerStatefulWidget {
  final LiveSession session;

  const LiveViewerScreen({super.key, required this.session});

  @override
  ConsumerState<LiveViewerScreen> createState() => _LiveViewerScreenState();
}

class _LiveViewerScreenState extends ConsumerState<LiveViewerScreen> {
  late LiveSession _session;

  @override
  void initState() {
    super.initState();
    _session = widget.session;
    Future.microtask(_refreshSession);
  }

  Future<void> _refreshSession() async {
    final fresh = await ref.read(currentLiveSessionProvider.notifier).refreshNow();
    if (!mounted) return;
    if (fresh == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('The live service has ended.')),
      );
      Navigator.pop(context);
      return;
    }
    if (fresh.id != _session.id) {
      setState(() => _session = fresh);
    }
  }

  Future<void> _watchOnFacebook(BuildContext context) async {
    if (_session.facebookVideoUrl == null) return;
    final uri = Uri.parse(_session.facebookVideoUrl!);
    if (await canLaunchUrl(uri)) {
      await launchUrl(uri, mode: LaunchMode.externalApplication);
    } else if (context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Could not open the stream. Try again.')),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final session = _session;
    final hasPlayer = session.playbackUrl != null;
    final hasLink = session.facebookVideoUrl != null;

    return Scaffold(
      appBar: AppBar(title: const Text('Live Service')),
      body: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (hasPlayer)
              ClipRRect(
                borderRadius: BorderRadius.circular(12),
                child: LiveHlsPlayer(url: session.playbackUrl!),
              )
            else
              Container(
                height: 220,
                decoration: BoxDecoration(
                  color: const Color(0xFF2B2B2B),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Center(
                  child: hasLink
                      ? Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(Icons.facebook,
                                color: Colors.white54, size: 32),
                            const SizedBox(height: 8),
                            const Text(
                              'Tap below to watch on Facebook',
                              textAlign: TextAlign.center,
                              style:
                                  TextStyle(color: Colors.white54, fontSize: 12),
                            ),
                          ],
                        )
                      : const Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(Icons.live_tv,
                                color: Colors.white54, size: 32),
                            SizedBox(height: 8),
                            Text(
                              'Live now, stream starting soon',
                              textAlign: TextAlign.center,
                              style: TextStyle(
                                  color: Colors.white54,
                                  fontSize: 13,
                                  fontWeight: FontWeight.w600),
                            ),
                            SizedBox(height: 4),
                            Text(
                              'The video will appear here once it begins.',
                              textAlign: TextAlign.center,
                              style:
                                  TextStyle(color: Colors.white38, fontSize: 11),
                            ),
                          ],
                        ),
                ),
              ),
            const SizedBox(height: 16),
            Text(
              session.title,
              style: const TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w600,
                  color: AppColors.primary),
            ),
            const SizedBox(height: 4),
            Text(
              [session.preacherName, session.preacherPosition]
                  .where((s) => s != null && s.isNotEmpty)
                  .join(' · '),
              style:
                  const TextStyle(fontSize: 12, color: AppColors.textSecondary),
            ),
            if (hasLink) ...[
              const SizedBox(height: 16),
              if (hasPlayer)
                OutlinedButton.icon(
                  onPressed: () => _watchOnFacebook(context),
                  icon: const Icon(Icons.facebook),
                  label: const Text('Also watch on Facebook'),
                )
              else
                ElevatedButton.icon(
                  onPressed: () => _watchOnFacebook(context),
                  icon: const Icon(Icons.facebook),
                  label: const Text('Watch on Facebook'),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.primary,
                    padding: const EdgeInsets.symmetric(vertical: 16),
                  ),
                ),
            ],
          ],
        ),
      ),
    );
  }
}
