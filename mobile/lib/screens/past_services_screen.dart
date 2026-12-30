// lib/screens/past_services_screen.dart

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../config/app_colors.dart';
import '../models/live_recording.dart';
import '../providers/app_mode_provider.dart';
import '../providers/live_session_provider.dart';
import '../services/api/live_session_api.dart';
import 'recording_player_screen.dart';

/// "Watch Past Services" — every recording the media server has kept,
/// newest first. Tap one to play it in the app. Pastors also get delete
/// controls (one recording, or all of them).
class PastServicesScreen extends ConsumerWidget {
  const PastServicesScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final recordingsAsync = ref.watch(pastRecordingsProvider);
    final isPastor = ref.watch(appModeProvider).value == AppMode.pastor;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Past Services'),
        actions: [
          if (isPastor)
            IconButton(
              icon: const Icon(Icons.delete_sweep_outlined),
              tooltip: 'Delete all recordings',
              onPressed: recordingsAsync.hasValue &&
                      (recordingsAsync.value?.isNotEmpty ?? false)
                  ? () => _confirmDeleteAll(context, ref)
                  : null,
            ),
        ],
      ),
      body: recordingsAsync.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (err, _) => _ErrorState(
          onRetry: () => ref.invalidate(pastRecordingsProvider),
        ),
        data: (recordings) => RefreshIndicator(
          onRefresh: () async => ref.invalidate(pastRecordingsProvider),
          child: recordings.isEmpty
              ? const _EmptyState()
              : ListView.separated(
                  padding: const EdgeInsets.all(16),
                  itemCount: recordings.length,
                  separatorBuilder: (_, _) => const SizedBox(height: 10),
                  itemBuilder: (context, i) => _RecordingTile(
                    recording: recordings[i],
                    onDelete: isPastor
                        ? () => _confirmDelete(context, ref, recordings[i])
                        : null,
                  ),
                ),
        ),
      ),
    );
  }

  Future<void> _confirmDelete(
    BuildContext context,
    WidgetRef ref,
    LiveRecording recording,
  ) async {
    final title = recording.title ?? 'this recording';
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Delete this recording?'),
        content: Text(
          '"$title" will be permanently deleted from the server. '
          'This cannot be undone.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: const Text('Cancel'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, true),
            style: TextButton.styleFrom(foregroundColor: AppColors.error),
            child: const Text('Delete'),
          ),
        ],
      ),
    );
    if (confirmed != true || !context.mounted) return;
    try {
      await LiveSessionApi().deleteRecording(recording.start);
      ref.invalidate(pastRecordingsProvider);
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Recording deleted.')),
        );
      }
    } catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(_friendlyDeleteError(e))),
        );
      }
    }
  }

  Future<void> _confirmDeleteAll(BuildContext context, WidgetRef ref) async {
    final count = ref.read(pastRecordingsProvider).value?.length ?? 0;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Delete all recordings?'),
        content: Text(
          'All $count past service recordings will be permanently deleted '
          'from the server. This cannot be undone.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: const Text('Cancel'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, true),
            style: TextButton.styleFrom(foregroundColor: AppColors.error),
            child: const Text('Delete all'),
          ),
        ],
      ),
    );
    if (confirmed != true || !context.mounted) return;
    try {
      final deleted = await LiveSessionApi().deleteAllRecordings();
      ref.invalidate(pastRecordingsProvider);
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              deleted > 0
                  ? '$deleted recording${deleted == 1 ? '' : 's'} deleted.'
                  : 'No recordings to delete.',
            ),
          ),
        );
      }
    } catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(_friendlyDeleteError(e))),
        );
      }
    }
  }

  // Old backends have no delete route (404), the media server's control
  // API may be off (502), or the caller isn't a pastor (401/403).
  static String _friendlyDeleteError(Object e) {
    if (e is DioException) {
      final status = e.response?.statusCode;
      final data = e.response?.data;
      final msg = data is Map<String, dynamic> && data['message'] is String
          ? data['message'] as String
          : null;
      if (status == 404 && msg != 'Recording not found') {
        return 'This server cannot delete recordings yet (backend update needed).';
      }
      if (msg != null && msg.isNotEmpty) return msg;
      if (status == 401 || status == 403) {
        return 'Only pastors can delete recordings.';
      }
    }
    return 'Could not delete the recording. Try again.';
  }
}

class _RecordingTile extends StatelessWidget {
  final LiveRecording recording;
  final VoidCallback? onDelete;
  const _RecordingTile({required this.recording, this.onDelete});

  static const _months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];

  String _fmtDate(DateTime d) =>
      '${d.day.toString().padLeft(2, '0')} ${_months[d.month - 1]} ${d.year}';

  String _fmtDuration(double seconds) {
    final total = seconds.round();
    final h = total ~/ 3600;
    final m = (total % 3600) ~/ 60;
    if (h > 0) return '$h h ${m.toString().padLeft(2, '0')} min';
    if (m > 0) return '$m min';
    return '$total sec';
  }

  @override
  Widget build(BuildContext context) {
    final title = recording.title ?? 'Service — ${_fmtDate(recording.startedAt)}';
    return Material(
      color: AppColors.surface,
      borderRadius: BorderRadius.circular(10),
      child: InkWell(
        borderRadius: BorderRadius.circular(10),
        onTap: () => Navigator.push(
          context,
          MaterialPageRoute(
            builder: (_) => RecordingPlayerScreen(recording: recording),
          ),
        ),
        child: Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(10),
            border: Border.all(color: const Color(0xFFD8D3C4)),
          ),
          child: Row(
            children: [
              Container(
                width: 48,
                height: 48,
                decoration: BoxDecoration(
                  color: AppColors.primary,
                  borderRadius: BorderRadius.circular(8),
                ),
                child: const Icon(Icons.play_arrow,
                    color: Colors.white, size: 28),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w600,
                        color: AppColors.primary,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      [
                        if (recording.preacherName != null &&
                            recording.preacherName!.isNotEmpty)
                          recording.preacherName!,
                        _fmtDate(recording.startedAt),
                        _fmtDuration(recording.durationSeconds),
                      ].join(' · '),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                          fontSize: 11, color: AppColors.textSecondary),
                    ),
                  ],
                ),
              ),
              if (onDelete != null) ...[
                const SizedBox(width: 4),
                IconButton(
                  onPressed: onDelete,
                  tooltip: 'Delete recording',
                  padding: EdgeInsets.zero,
                  constraints: const BoxConstraints(minWidth: 36, minHeight: 36),
                  icon: const Icon(Icons.delete_outline,
                      color: AppColors.error, size: 20),
                ),
              ],
              const Icon(Icons.chevron_right,
                  color: AppColors.textSecondary, size: 20),
            ],
          ),
        ),
      ),
    );
  }
}

class _EmptyState extends StatelessWidget {
  const _EmptyState();

  @override
  Widget build(BuildContext context) {
    return ListView(
      children: const [
        SizedBox(height: 120),
        Icon(Icons.video_library_outlined,
            size: 56, color: AppColors.textSecondary),
        SizedBox(height: 12),
        Center(
          child: Text(
            'No recordings yet',
            style: TextStyle(
                fontSize: 15,
                fontWeight: FontWeight.w600,
                color: AppColors.primary),
          ),
        ),
        SizedBox(height: 6),
        Center(
          child: Padding(
            padding: EdgeInsets.symmetric(horizontal: 40),
            child: Text(
              'Past services will appear here after the first live stream ends.',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 12, color: AppColors.textSecondary),
            ),
          ),
        ),
      ],
    );
  }
}

class _ErrorState extends StatelessWidget {
  final VoidCallback onRetry;
  const _ErrorState({required this.onRetry});

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icon(Icons.cloud_off, size: 48, color: AppColors.textSecondary),
          const SizedBox(height: 10),
          const Text(
            'Could not load past services.',
            style: TextStyle(fontSize: 13, color: AppColors.textSecondary),
          ),
          const SizedBox(height: 8),
          TextButton(onPressed: onRetry, child: const Text('Try again')),
        ],
      ),
    );
  }
}
