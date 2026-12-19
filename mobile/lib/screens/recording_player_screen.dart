// lib/screens/recording_player_screen.dart

import 'package:flutter/material.dart';
import 'package:video_player/video_player.dart';

import '../config/app_colors.dart';
import '../models/live_recording.dart';

/// Plays a recorded past service (MP4 from the self-hosted playback
/// server). Seekable, unlike the live HLS player.
class RecordingPlayerScreen extends StatefulWidget {
  final LiveRecording recording;

  const RecordingPlayerScreen({super.key, required this.recording});

  @override
  State<RecordingPlayerScreen> createState() => _RecordingPlayerScreenState();
}

class _RecordingPlayerScreenState extends State<RecordingPlayerScreen> {
  VideoPlayerController? _controller;
  String? _error;
  bool _showControls = true;
  bool _disposed = false;

  @override
  void initState() {
    super.initState();
    _connect();
  }

  Future<void> _connect() async {
    setState(() {
      _error = null;
    });
    await _controller?.dispose();
    if (_disposed) return;
    final controller =
        VideoPlayerController.networkUrl(Uri.parse(widget.recording.videoUrl));
    try {
      await controller.initialize();
      if (_disposed) {
        await controller.dispose();
        return;
      }
      controller.addListener(_onTick);
      setState(() => _controller = controller);
    } catch (_) {
      await controller.dispose();
      if (_disposed) return;
      setState(
        () => _error = 'Could not load the video. Check your connection.',
      );
    }
  }

  void _onTick() {
    if (!mounted) return;
    setState(() {}); // refresh position/duration
  }

  void _togglePlay() {
    final c = _controller;
    if (c == null) return;
    c.value.isPlaying ? c.pause() : c.play();
    setState(() {});
  }

  void _seek(double seconds) {
    _controller?.seekTo(Duration(seconds: seconds.round()));
  }

  String _fmt(Duration d) {
    final h = d.inHours;
    final m = d.inMinutes.remainder(60).toString().padLeft(2, '0');
    final s = d.inSeconds.remainder(60).toString().padLeft(2, '0');
    return h > 0 ? '$h:$m:$s' : '$m:$s';
  }

  @override
  void dispose() {
    _disposed = true;
    _controller?.removeListener(_onTick);
    _controller?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = _controller;
    final ready = c != null && c.value.isInitialized;
    final duration = ready ? c.value.duration : Duration.zero;
    final position = ready ? c.value.position : Duration.zero;

    return Scaffold(
      appBar: AppBar(
        title: Text(
          widget.recording.title ?? 'Past Service',
          style: const TextStyle(fontSize: 16),
        ),
      ),
      body: Column(
        children: [
          GestureDetector(
            onTap: () => setState(() => _showControls = !_showControls),
            child: Container(
              color: const Color(0xFF111111),
              child: AspectRatio(
                aspectRatio: ready && c.value.aspectRatio > 0
                    ? c.value.aspectRatio
                    : 16 / 9,
                child: ready
                    ? Stack(
                        alignment: Alignment.center,
                        children: [
                          VideoPlayer(c),
                          if (_showControls && !c.value.isPlaying)
                            GestureDetector(
                              onTap: _togglePlay,
                              child: Container(
                                padding: const EdgeInsets.all(14),
                                decoration: const BoxDecoration(
                                  color: Colors.black54,
                                  shape: BoxShape.circle,
                                ),
                                child: const Icon(Icons.play_arrow,
                                    color: Colors.white, size: 48),
                              ),
                            ),
                        ],
                      )
                    : Center(
                        child: _error == null
                            ? const CircularProgressIndicator(
                                color: Colors.white54, strokeWidth: 2)
                            : Padding(
                                padding: const EdgeInsets.all(16),
                                child: Column(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    const Icon(Icons.error_outline,
                                        color: Colors.white54, size: 32),
                                    const SizedBox(height: 8),
                                    Text(
                                      _error!,
                                      textAlign: TextAlign.center,
                                      style: const TextStyle(
                                          color: Colors.white70,
                                          fontSize: 13),
                                    ),
                                    const SizedBox(height: 8),
                                    TextButton(
                                      onPressed: () {
                                        _controller = null;
                                        _connect();
                                      },
                                      child: const Text('Try again'),
                                    ),
                                  ],
                                ),
                              ),
                      ),
              ),
            ),
          ),
          if (ready) ...[
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 12),
              child: Row(
                children: [
                  IconButton(
                    onPressed: _togglePlay,
                    icon: Icon(
                      c.value.isPlaying ? Icons.pause : Icons.play_arrow,
                      color: AppColors.primary,
                    ),
                  ),
                  Text(_fmt(position),
                      style: const TextStyle(
                          fontSize: 12, color: AppColors.textSecondary)),
                  Expanded(
                    child: Slider(
                      value: position.inSeconds
                          .clamp(0, duration.inSeconds)
                          .toDouble(),
                      max: duration.inSeconds > 0
                          ? duration.inSeconds.toDouble()
                          : 1,
                      onChanged: _seek,
                      activeColor: AppColors.accent,
                    ),
                  ),
                  Text(_fmt(duration),
                      style: const TextStyle(
                          fontSize: 12, color: AppColors.textSecondary)),
                ],
              ),
            ),
          ],
          Expanded(
            child: Padding(
              padding: const EdgeInsets.all(20),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    widget.recording.title ??
                        'Service — ${_fmtDate(widget.recording.startedAt)}',
                    style: const TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w600,
                        color: AppColors.primary),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    [
                      if (widget.recording.preacherName != null &&
                          widget.recording.preacherName!.isNotEmpty)
                        widget.recording.preacherName!,
                      _fmtDate(widget.recording.startedAt),
                      _fmtDur(widget.recording.durationSeconds),
                    ].join('  ·  '),
                    style: const TextStyle(
                        fontSize: 12, color: AppColors.textSecondary),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  static const _months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];

  String _fmtDate(DateTime d) =>
      '${d.day.toString().padLeft(2, '0')} ${_months[d.month - 1]} ${d.year}';

  String _fmtDur(double seconds) {
    final total = seconds.round();
    final h = total ~/ 3600;
    final m = (total % 3600) ~/ 60;
    if (h > 0) return '$h h ${m.toString().padLeft(2, '0')} min';
    if (m > 0) return '$m min';
    return '$total sec';
  }
}
