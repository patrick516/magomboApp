class LiveRecording {
  final String id;
  final String? title; // from the nearest live session, if one matched
  final String? preacherName;
  final String start; // ISO timestamp from the media server
  final double durationSeconds;
  final String videoUrl; // direct MP4 address (public playback server)

  LiveRecording({
    required this.id,
    this.title,
    this.preacherName,
    required this.start,
    required this.durationSeconds,
    required this.videoUrl,
  });

  factory LiveRecording.fromJson(Map<String, dynamic> json) => LiveRecording(
        id: json['id'] as String,
        title: json['title'] as String?,
        preacherName: json['preacherName'] as String?,
        start: json['start'] as String,
        durationSeconds: (json['durationSeconds'] as num?)?.toDouble() ?? 0,
        videoUrl: json['videoUrl'] as String,
      );

  DateTime get startedAt => DateTime.parse(start).toLocal();
}
