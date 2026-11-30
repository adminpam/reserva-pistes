<?php

namespace App\Http\Controllers;

use App\Models\Club;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;

class ClubComparisonController extends Controller
{
    public function __invoke(Request $request)
    {
        $validator = Validator::make($request->query(), [
            'first' => ['bail', 'required', 'integer', 'min:1'],
            'second' => ['bail', 'required', 'integer', 'min:1'],
        ]);

        if ($validator->fails()) {
            return redirect()->route('home')->withErrors([
                'clubs' => 'Selecciona dos clubes del catálogo.',
            ], 'clubComparison');
        }

        $ids = array_map('intval', $validator->validated());
        $clubs = Club::with('courts.sport')->whereKey(array_values($ids))->get()->keyBy('id');

        if ($clubs->count() !== 2) {
            return redirect()->route('home')->withErrors([
                'clubs' => 'Selecciona dos clubes distintos que sigan en el catálogo.',
            ], 'clubComparison')->withInput($ids);
        }

        return view('clubs.compare', ['clubs' => [$clubs[$ids['first']], $clubs[$ids['second']]]]);
    }
}
