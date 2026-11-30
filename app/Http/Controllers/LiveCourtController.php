<?php

namespace App\Http\Controllers;

use App\Models\Sport;
use App\Services\MatchFinder;
use Illuminate\Http\Request;

class LiveCourtController extends Controller
{
    public function __invoke(Request $request, MatchFinder $finder)
    {
        $agenda = $finder->search([
            'date' => today()->toDateString(),
            'sports' => Sport::pluck('slug')->all(),
            'from_hour' => 0,
            'to_hour' => 24,
            'budget' => '9999.99',
            'kind' => 'all',
        ], $request->user(), agenda: true);

        return response()->view('live-court.index', $agenda)->header('Cache-Control', 'private, no-store');
    }
}
