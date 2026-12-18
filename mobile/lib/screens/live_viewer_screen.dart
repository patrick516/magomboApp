// lib/screens/live_viewer_screen.dart

import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import '../config/app_colors.dart';
import '../models/live_session.dart';
import 'live_hls_player.dart';

/// Members watch here. Priority: in-app HLS player (self-hosted stream),
/// then the pastor's Facebook link, then a "coming soon" placeholder.
class LiveViewerScreen extends StatelessWidget {
  final LiveSession session;

  const LiveViewerScreen({super.key, required this.session});

  Future<void> _watchOnFacebook(BuildContext context) async {
    if (session.facebookVideoUrl == null) return;
    final uri = Uri.parse(session.facebookVideoUrl!);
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
