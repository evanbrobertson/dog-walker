import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { requireOwner } from '@/lib/auth/session';

export const metadata = { title: 'Settings' };

export default async function SettingsPage() {
  const session = await requireOwner();

  return (
    <div className="mx-auto max-w-md space-y-6 px-4 pb-8 pt-10">
      <header>
        <h1 className="font-display text-3xl tracking-tight">Settings</h1>
      </header>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Account</CardTitle>
          <CardDescription>{session.email}</CardDescription>
        </CardHeader>
        <CardContent>
          <form action="/logout" method="post">
            <Button type="submit" variant="outline" size="sm">
              Sign out
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Notifications</CardTitle>
          <CardDescription>
            Push notifications are managed from the Home screen. iOS requires the app to be
            installed to your Home Screen first.
          </CardDescription>
        </CardHeader>
      </Card>

      <p className="text-center text-xs text-muted-foreground">
        Questions? Email{' '}
        <a href="mailto:hello@example.com" className="underline">
          hello@example.com
        </a>
        .
      </p>
    </div>
  );
}
