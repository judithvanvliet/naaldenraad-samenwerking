import { Link } from "react-router-dom";

const NotFound = () => (
  <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-creme p-6 text-center">
    <h1 className="m-0 font-kop text-4xl font-medium text-magenta">Deze pagina bestaat niet</h1>
    <Link to="/" className="knop-primair">Naar de voorpagina</Link>
  </main>
);

export default NotFound;
