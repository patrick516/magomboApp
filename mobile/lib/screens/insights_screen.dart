// lib/screens/insights_screen.dart
//
// Monthly church report for pastors — month stepper + stat cards.

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../config/app_colors.dart';
import '../providers/content_provider.dart';

class InsightsScreen extends ConsumerStatefulWidget {
  const InsightsScreen({super.key});

  @override
  ConsumerState<InsightsScreen> createState() => _InsightsScreenState();
}

class _InsightsScreenState extends ConsumerState<InsightsScreen> {
  late DateTime _month;

  @override
  void initState() {
    super.initState();
    final now = DateTime.now();
    _month = DateTime(now.year, now.month, 1);
  }

  String get _monthKey =>
      '${_month.year}-${_month.month.toString().padLeft(2, '0')}';

  String get _monthLabel {
    const names = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ];
    return '${names[_month.month - 1]} ${_month.year}';
  }

  bool get _isCurrentMonth {
    final now = DateTime.now();
    return _month.year == now.year && _month.month == now.month;
  }

  void _shift(int delta) {
    setState(() => _month = DateTime(_month.year, _month.month + delta, 1));
  }

  @override
  Widget build(BuildContext context) {
    final insightsAsync = ref.watch(monthlyInsightsProvider(_monthKey));

    return Scaffold(
      appBar: AppBar(title: const Text('Insights')),
      body: Column(
        children: [
          Container(
            color: AppColors.surface,
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 8),
            child: Row(
              children: [
                IconButton(
                  onPressed: () => _shift(-1),
                  icon: const Icon(Icons.chevron_left, color: AppColors.primary),
                ),
                Expanded(
                  child: Text(
                    _monthLabel,
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w700,
                      color: AppColors.primary,
                    ),
                  ),
                ),
                IconButton(
                  onPressed: _isCurrentMonth ? null : () => _shift(1),
                  icon: Icon(
                    Icons.chevron_right,
                    color: _isCurrentMonth ? AppColors.textSecondary : AppColors.primary,
                  ),
                ),
              ],
            ),
          ),
          const Divider(height: 1),
          Expanded(
            child: insightsAsync.when(
              loading: () => const Center(child: CircularProgressIndicator()),
              error: (err, _) => ListView(
                children: [
                  const SizedBox(height: 200),
                  Center(
                    child: Text('Could not load the report.\n$err',
                        textAlign: TextAlign.center),
                  ),
                ],
              ),
              data: (insights) => RefreshIndicator(
                color: AppColors.accent,
                onRefresh: () async {
                  ref.invalidate(monthlyInsightsProvider(_monthKey));
                  await ref.read(monthlyInsightsProvider(_monthKey).future);
                },
                child: ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    _Section(
                      title: 'PRAYER REQUESTS',
                      children: [
                        _Stat(value: '${insights.prayerNew}', label: 'New'),
                        _Stat(value: '${insights.prayerChecked}', label: 'Prayer list'),
                        _Stat(value: '${insights.prayerDone}', label: 'Done'),
                        _Stat(value: '${insights.prayerTotal}', label: 'Total'),
                      ],
                    ),
                    _Section(
                      title: 'TESTIMONIES',
                      children: [
                        _Stat(value: '${insights.testimoniesShared}', label: 'Shared'),
                        _Stat(value: '${insights.testimoniesRead}', label: 'Read'),
                        _Stat(value: '${insights.testimoniesArchived}', label: 'Archived'),
                      ],
                    ),
                    _Section(
                      title: 'APP USERS',
                      children: [
                        _Stat(value: '${insights.usersActive}', label: 'Active'),
                        _Stat(value: '${insights.usersNew}', label: 'New'),
                        _Stat(value: '${insights.usersTotal}', label: 'Total'),
                      ],
                    ),
                    _Section(
                      title: 'SMALL GROUPS',
                      children: [
                        _Stat(value: '${insights.groupMembers}', label: 'Members'),
                        _Stat(value: '${insights.groupJoins}', label: 'Joins'),
                        _Stat(value: '${insights.groupPosts}', label: 'Posts'),
                        _Stat(value: '${insights.groupComments}', label: 'Comments'),
                      ],
                    ),
                    _Section(
                      title: 'LIVE & RECORDINGS',
                      children: [
                        _Stat(value: '${insights.liveSessions}', label: 'Live sessions'),
                        _Stat(value: '${insights.liveMinutes}', label: 'Live minutes'),
                        _Stat(value: '${insights.sermonThemes}', label: 'Sermons'),
                        _Stat(value: '${insights.sermonRecordings}', label: 'Recordings'),
                      ],
                    ),
                    _Section(
                      title: 'GIVING & ANNOUNCEMENTS',
                      children: [
                        _Stat(value: '${insights.donationAmount}', label: 'Donated (MWK)'),
                        _Stat(value: '${insights.donationCount}', label: 'Donations'),
                        _Stat(value: '${insights.announcements}', label: 'Announcements'),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _Section extends StatelessWidget {
  final String title;
  final List<Widget> children;
  const _Section({required this.title, required this.children});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 18),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: const TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w700,
              letterSpacing: 1,
              color: AppColors.textSecondary,
            ),
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              for (var i = 0; i < children.length; i++) ...[
                if (i > 0) const SizedBox(width: 8),
                Expanded(child: children[i]),
              ],
            ],
          ),
        ],
      ),
    );
  }
}

class _Stat extends StatelessWidget {
  final String value;
  final String label;
  const _Stat({required this.value, required this.label});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 6),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: const Color(0xFFD8D3C4)),
      ),
      child: Column(
        children: [
          Text(
            value,
            style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700, color: AppColors.primary),
          ),
          const SizedBox(height: 2),
          Text(
            label,
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 10, color: AppColors.textSecondary),
          ),
        ],
      ),
    );
  }
}