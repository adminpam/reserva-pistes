<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\ViewErrorBag;
use Symfony\Component\HttpFoundation\Response;

// Solo los envíos mejorados piden este contrato; sin JS se conserva HTML/redirect.
class FormSubmissionResponse
{
    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);
        if ($request->header('X-Reserva-Pistes-Form') !== '1' || ! $request->expectsJson() || ! $response instanceof RedirectResponse) {
            return $response;
        }

        $errors = $request->hasSession() ? $request->session()->get('errors') : null;
        $messages = [];
        if ($errors instanceof ViewErrorBag) {
            foreach ($errors->getBags() as $bag) {
                foreach ($bag->messages() as $key => $values) {
                    $messages[$key] = $values;
                }
            }
        }
        if ($messages !== []) {
            // Se muestran en el formulario actual, no se arrastran al próximo GET.
            $request->session()->forget(['errors', '_old_input']);
            $result = response()->json(['message' => 'Revisa los datos indicados.', 'errors' => $messages], 422);
        } else {
            // No seguir aquí el redirect: el GET final debe conservar sus flashes.
            $result = response()->json(['redirect' => $response->getTargetUrl()]);
        }
        foreach ($response->headers->getCookies() as $cookie) {
            $result->headers->setCookie($cookie);
        }

        return $result->header('Cache-Control', 'private, no-store');
    }
}
