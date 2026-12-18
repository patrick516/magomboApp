// lib/screens/live_hls_player.dart

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:video_player/video_player.dart';

import '../config/app_colors.dart';

/// Plays the live HLS stream inside the app (self-hosted media server).
/// The playlist can lag the broadcast by a few seconds and may not exist
/// until the pastor actually starts pushing, so connection failures
/// retry automatically before giving the user a manual retry.
class LiveHlsPlayer extends StatefulWidget {
  final String url;

  const LiveHlsPlayer({super.key, required this.url});

  @override
  State<LiveHlsPlayer> createState() => _LiveHlsPlayerState();
}

class _LiveHlsPlayerState extends State<LiveHlsPlayer> {
  VideoPlayerController? _controller;
  String? _message;
  int _attempts = 0;
  Timer? _retry;
  bool _disposed = false;

  @override
  void initState() {
    super.initState();
    _connect();
  }

  Future<void> _connect() async {
    setState(() {
      _message = null;
      if (_attempts == 0) _message = 'Connecting to the live stream…';
    });
    await _controller?.dispose();
    if (_disposed) return;
    final controller = VideoPlayerController.networkUrl(Uri.parse(widget.url));
    try {
      await controller.initialize();
      if (_disposed) {
        await controller.dispose();
        return;
      }
      await controller.setLooping(true);
      await controller.play();
      setState(() {
        _controller = controller;
        _message = null;
        _attempts = 0;
      });
    } catch (_) {
      await controller.dispose();
      if (_disposed) return;
      _attempts++;
      if (_attempts >= 12) {
        // ~2 minutes of trying: the stream genuinely hasn't started.
        setState(() => _message = 'The stream hasn\'t started yet.');
        return;
      }
      setState(() =>
          _message = 'Waiting for the stream… (attempt $_attempts)');
      _retry = Timer(const Duration(seconds: 5), _connect);
    }
  }

  void _togglePlay() {
    final controller = _controller;
    if (controller == null) return;
    controller.value.isPlaying ? controller.pause() : controller.play();
    setState(() {});
  }

  @override
  void dispose() {
    _disposed = true;
    _retry?.cancel();
    _controller?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final controller = _controller;
    final ready = controller != null && controller.value.isInitialized;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          decoration: const BoxDecoration(color: Color(0xFF111111)),
          child: AspectRatio(
            aspectRatio: ready && controller.value.aspectRatio > 0
                ? controller.value.aspectRatio
                : 16 / 9,
            child: ready
                ? Stack(
                    alignment: Alignment.center,
                    children: [
                      VideoPlayer(controller),
                      if (!controller.value.isPlaying)
                        GestureDetector(
                          onTap: _togglePlay,
                          child: Container(
                            padding: const EdgeInsets.all(14),
                            decoration: const BoxDecoration(
                              color: Colors.black54,
                              shape: BoxShape.circle,
                            ),
                            child: const Icon(Icons.play_arrow,
                                color: Colors.white, size: 40),
                          ),
                        ),
                      Positioned(
                        top: 8,
                        right: 8,
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                              horizontal: 7, vertical: 3),
                          decoration: BoxDecoration(
                            color: AppColors.error,
                            borderRadius: BorderRadius.circular(4),
                          ),
                          child: const Text('LIVE',
                              style: TextStyle(
                                  color: Colors.white,
                                  fontSize: 10,
                                  fontWeight: FontWeight.bold)),
                        ),
                      ),
                    ],
                  )
                : Center(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        if (_message != 'The stream hasn\'t started yet.')
                          const CircularProgressIndicator(
                              color: Colors.white54, strokeWidth: 2),
                        const SizedBox(height: 10),
                        Text(
                          _message ?? 'Connecting…',
                          textAlign: TextAlign.center,
                          style: const TextStyle(
                              color: Colors.white70, fontSize: 13),
                        ),
                        if (_message == 'The stream hasn\'t started yet.') ...[
                          const SizedBox(height: 10),
                          TextButton(
                            onPressed: () {
                              _attempts = 0;
                              _connect();
                            },
                            child: const Text('Try again'),
                          ),
                        ],
                      ],
                    ),
                  ),
          ),
        ),
        if (ready)
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              IconButton(
                onPressed: _togglePlay,
                icon: Icon(
                  controller.value.isPlaying ? Icons.pause : Icons.play_arrow,
                  color: AppColors.primary,
                ),
              ),
              Text(
                controller.value.isPlaying
                    ? 'Watching live'
                    : 'Paused',
                style: const TextStyle(
                    fontSize: 12, color: AppColors.textSecondary),
              ),
            ],
          ),
      ],
    );
  }
}
