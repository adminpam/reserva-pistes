<?php

namespace App\Http\Controllers;

use App\Models\Sport;
use App\Services\MatchFinder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\MessageBag;
use Illuminate\Support\ViewErrorBag;
use Illuminate\Validation\ValidationException;

class MatchFinderController extends Controller
{
    public function __invoke(Request $request, MatchFinder $finder)
    {
        $searched = $request->routeIs('finder.results') || $request->query->has('find');
        $defaults = ['date' => now()->addDay()->toDateString(), 'sports' => [],
            'from_hour' => 18, 'to_hour' => 22, 'budget' => '15', 'kind' => 'all'];
        $filters = $defaults;
        $result = null;
        $errors = new MessageBag();
        if ($searched) {
            $validator = Validator::make($request->query(), [
                'date' => ['bail', 'required', 'date_format:Y-m-d', 'after_or_equal:'.now()->toDateString(), 'before_or_equal:'.now()->addDays(90)->toDateString()],
                'sports' => ['required', 'array', 'list', 'min:1', 'max:32'],
                'sports.*' => ['bail', 'required', 'string', 'max:100', 'distinct', 'exists:sports,slug'],
                'from_hour' => ['bail', 'required', 'integer', 'between:0,23'],
                'to_hour' => ['bail', 'required', 'integer', 'between:1,24', 'gt:from_hour'],
                'budget' => ['bail', 'required', 'string', 'regex:/\A(?:0|[1-9][0-9]{0,3})(?:[.,][0-9]{1,2})?\z/'],
                'kind' => ['sometimes', 'string', 'in:all,matches,courts'],
            ], [
                'sports.required' => 'Selecciona al menos un deporte.',
                'sports.min' => 'Selecciona al menos un deporte.',
                'sports.*.exists' => 'Algún deporte ya no está disponible. Actualiza la búsqueda.',
                'to_hour.gt' => 'La hora final debe ser posterior a la inicial.',
                'budget.regex' => 'Introduce un importe de 0 a 9999,99 €, con un máximo de dos decimales.',
            ], ['date' => 'fecha', 'sports' => 'deportes', 'sports.*' => 'deporte',
                'from_hour' => 'hora inicial', 'to_hour' => 'hora final', 'budget' => 'presupuesto', 'kind' => 'tipo de opción']);
            if ($validator->fails()) {
                if ($request->routeIs('finder.results')) {
                    return response()->json(['message' => 'Revisa los filtros de búsqueda.', 'errors' => $validator->errors()], 422)
                        ->header('Cache-Control', 'private, no-store');
                }
                if ($request->expectsJson()) {
                    throw new ValidationException($validator);
                }
                $errors = $validator->errors();
                // Conservar solo valores escalares seguros; nunca convertir arrays en texto.
                foreach (array_keys($defaults) as $key) {
                    $value = $request->query($key);
                    if ($key !== 'sports' && is_string($value)) {
                        $filters[$key] = mb_substr($value, 0, 100);
                    }
                }
                $filters['sports'] = array_values(array_intersect(Sport::pluck('slug')->all(),
                    array_filter((array) $request->query('sports', []), 'is_string')));
            } else {
                $filters = array_replace($defaults, $validator->validated());
                $result = $finder->search($filters, $request->user());
            }
        }
        if ($request->routeIs('finder.results')) {
            return response()->json($result)->header('Cache-Control', 'private, no-store');
        }

        return response()->view('finder.index', [
            'sports' => Sport::orderBy('name')->get(), 'filters' => $filters,
            'result' => $result, 'searched' => $searched,
            'errors' => (new ViewErrorBag())->put('default', $errors),
        ], $errors->isEmpty() ? 200 : 422)->header('Cache-Control', 'private, no-store');
    }
}
