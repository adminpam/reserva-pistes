<?php

namespace App\Http\Controllers;

use App\Models\Booking;
use Illuminate\Http\Request;

class MatchCalendarController extends Controller
{
    public function __invoke(Request $request, Booking $booking)
    {
        abort_unless($booking->user_id === $request->user()->id, 403);
        abort_unless($booking->is_open && $booking->status === 'confirmed' && $booking->starts_at->isFuture(), 404);
        $booking->load('court.club', 'court.sport');

        $club = $booking->court->club;
        $lines = [
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            'PRODID:-//Reserva Pistes//Partidos//ES',
            'BEGIN:VEVENT',
            'UID:partido-'.$booking->id.'@'.$request->getHost(),
            'DTSTAMP:'.$this->utc(now()),
            'DTSTART:'.$this->courtTimeUtc($booking->starts_at),
            'DTEND:'.$this->courtTimeUtc($booking->ends_at),
            'SUMMARY:'.$this->escape('Partido de '.$booking->court->sport->name),
            'LOCATION:'.$this->escape(implode(', ', array_filter([$club->name, $club->address, $club->city]))),
            'URL:'.route('matches.index', ['invitation' => $booking->id]),
            'END:VEVENT',
            'END:VCALENDAR',
        ];

        return response(implode("\r\n", array_map([$this, 'fold'], $lines))."\r\n", 200, [
            'Content-Type' => 'text/calendar; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="partido-'.$booking->id.'.ics"',
            'Cache-Control' => 'private, no-store',
        ]);
    }

    private function courtTimeUtc(\DateTimeInterface $date): string
    {
        // La reserva guarda la hora de la pista como hora local del catálogo.
        $local = new \DateTimeImmutable($date->format('Y-m-d H:i:s'), new \DateTimeZone('Europe/Madrid'));

        return $this->utc($local);
    }

    private function utc(\DateTimeInterface $date): string
    {
        return \DateTimeImmutable::createFromInterface($date)
            ->setTimezone(new \DateTimeZone('UTC'))->format('Ymd\THis\Z');
    }

    private function escape(string $value): string
    {
        return str_replace(["\\", "\r\n", "\r", "\n", ";", ","], ["\\\\", "\\n", "\\n", "\\n", "\\;", "\\,"], $value);
    }

    private function fold(string $line): string
    {
        $folded = '';
        while (strlen($line) > 75) {
            $part = mb_strcut($line, 0, 75, 'UTF-8');
            $folded .= $part."\r\n";
            $line = ' '.substr($line, strlen($part));
        }

        return $folded.$line;
    }
}
