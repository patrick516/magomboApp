// lib/providers/live_session_provider.dart

import 'dart:async';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../models/live_session.dart';
import '../models/live_recording.dart';
import '../services/api/live_session_api.dart';

/// Member-facing: polls the backend for whether anyone is currently live.
/// Polling (not push) for now — see conversation notes on why, and revisit
/// once FCM is wired in for the Notifications feature.
class CurrentLiveSessionNotifier extends AsyncNotifier<LiveSession?> {
  Timer? _timer;
  final _api = LiveSessionApi();

  @override
  Future<LiveSession?> build() async {
    ref.onDispose(() => _timer?.cancel());
    _timer = Timer.periodic(const Duration(seconds: 45), (_) => _refresh());
    return _api.getCurrentLiveSession();
  }

  Future<LiveSession?> _refresh() async {
    try {
      final session = await _api.getCurrentLiveSession();
      state = AsyncData(session);
      return session;
    } catch (_) {
      // Keep the last known state on a failed poll rather than flashing
      // an error banner every 45 seconds on a flaky connection.
      return state.value;
    }
  }

  /// Returns the freshest session (null when nobody is live anymore) so
  /// callers like the viewer can react immediately instead of waiting for
  /// the next 45-second poll.
  Future<LiveSession?> refreshNow() => _refresh();
}

final currentLiveSessionProvider =
    AsyncNotifierProvider<CurrentLiveSessionNotifier, LiveSession?>(
  CurrentLiveSessionNotifier.new,
);

/// Past service recordings (MediaMTX playback list), newest first.
/// Refreshed on each screen open — recordings only change when a
/// service ends, so no polling needed.
final pastRecordingsProvider = FutureProvider<List<LiveRecording>>((ref) {
  return LiveSessionApi().getRecordings();
});

/// Pastor-facing: start/end their own live session.
class PastorLiveNotifier extends Notifier<LiveSession?> {
  final _api = LiveSessionApi();

  @override
  LiveSession? build() => null;

  Future<void> goLive({
    required String preacherId,
    required String title,
    String? facebookVideoUrl,
  }) async {
    final session = await _api.startLiveSession(
      preacherId: preacherId,
      title: title,
      facebookVideoUrl: facebookVideoUrl,
    );
    state = session;
  }

  /// Ends the live session. With [discardRecording] the backend also wipes
  /// the recording from the media server; returns how many segments were
  /// discarded, or null when the server reported no count (older backend
  /// that ignores the flag).
  Future<int?> endLive({bool discardRecording = false}) async {
    if (state == null) return null;
    final discarded = await _api.endLiveSession(
      state!.id,
      discardRecording: discardRecording,
    );
    state = null;
    return discarded;
  }
}

final pastorLiveProvider =
    NotifierProvider<PastorLiveNotifier, LiveSession?>(PastorLiveNotifier.new);