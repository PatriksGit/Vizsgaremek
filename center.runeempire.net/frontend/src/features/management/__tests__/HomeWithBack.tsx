import { useNavigate } from 'react-router'

/** A home page with the browser's Back button on it. */
export function HomeWithBack() {
  const navigate = useNavigate()
  return (
    <>
      <h1>Főoldal</h1>
      <button type="button" onClick={() => navigate(-1)}>
        Vissza (böngésző)
      </button>
    </>
  )
}
